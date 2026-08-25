-- Payment management review fixes (docs/basic-design_payment-management.md v1.3).
--
-- 1. Business dates are JST calendar dates (DP-09): the DB runs in UTC, so
--    every "today" comparison goes through jst_today().
-- 2. Idempotent registration (DP-05) is checked BEFORE the close check, so a
--    replayed bank-statement line still returns the existing payment after the
--    period was closed.
-- 3. Close vs mutation race: writers take the tenant row FOR SHARE while the
--    close takes it FOR UPDATE, so an allocation can no longer slip into a
--    period that is being closed concurrently. Lock order is always
--    tenants -> payments -> orders across every payment RPC.
-- 4. Existence oracle: tenant scoping moved into the row lookup, so a foreign
--    UUID reads as NOT_FOUND instead of FORBIDDEN (and is never row-locked).
-- 5. void_payment: a mis-registered payment with zero net allocations can be
--    voided (manager+). Voiding releases its external_ref for re-import.
-- 6. set_order_amount: order totals become maintainable in-app (producer+),
--    with the new invariant total_amount >= net allocated (INV-08).
-- 7. Demo quota moves inside the RPCs: quota consumption now commits or rolls
--    back atomically with the write, and cannot be bypassed by calling the
--    RPCs directly.
-- 8. Orders with standing allocations can no longer be soft-deleted.
-- 9. received_at may not be in the future; effective_on may not precede the
--    payment's received_at (INV-09). Currency is pinned to JPY for v1.

-- ---------------------------------------------------------------------------
-- 0. JST business-date helper (DP-09)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.jst_today()
RETURNS DATE
LANGUAGE sql
STABLE
AS $$
  SELECT (now() AT TIME ZONE 'Asia/Tokyo')::date;
$$;

-- ---------------------------------------------------------------------------
-- 1. Correct the prereq backfill: fabricated amounts must never reach real
--    tenants. Only rows that nothing was allocated against are reset.
-- ---------------------------------------------------------------------------

UPDATE public.orders o
SET total_amount = 0
WHERE o.total_amount <> 0
  AND o.tenant_id NOT IN (SELECT t.id FROM public.tenants t WHERE t.is_demo)
  AND NOT EXISTS (
    SELECT 1 FROM public.payment_allocations pa WHERE pa.order_id = o.id
  );

-- ---------------------------------------------------------------------------
-- 2. payments: void support + JPY pin. Voiding releases the external_ref so a
--    corrected re-import can register a fresh payment under the same key.
-- ---------------------------------------------------------------------------

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES auth.users(id);

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_currency_jpy_v1;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_currency_jpy_v1 CHECK (currency = 'JPY');

DROP INDEX IF EXISTS public.idx_payments_tenant_external_ref;
CREATE UNIQUE INDEX idx_payments_tenant_external_ref
ON public.payments(tenant_id, external_ref)
WHERE external_ref IS NOT NULL AND voided_at IS NULL;

-- ---------------------------------------------------------------------------
-- 3. Orders with a non-zero net allocated amount cannot be soft-deleted:
--    otherwise the money keeps counting on the payment side while vanishing
--    from the order side.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.orders_block_soft_delete_with_allocations()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    IF COALESCE((
      SELECT SUM(pa.amount) FROM public.payment_allocations pa WHERE pa.order_id = NEW.id
    ), 0) <> 0 THEN
      RAISE EXCEPTION 'ORDER_HAS_ALLOCATIONS: reverse the allocations before deleting the order';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_block_soft_delete_with_allocations ON public.orders;
CREATE TRIGGER trg_orders_block_soft_delete_with_allocations
BEFORE UPDATE OF deleted_at ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.orders_block_soft_delete_with_allocations();

-- ---------------------------------------------------------------------------
-- 4. Views: voided payments surface their state; the list summary aggregates
--    in the database instead of shipping every open row to the app.
--    (CREATE OR REPLACE VIEW only appends columns, so voided_* come last.)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_payment_balance
WITH (security_invoker = true)
AS
SELECT
  p.id AS payment_id,
  p.tenant_id,
  p.payment_no,
  p.received_at,
  p.amount,
  p.currency,
  p.method,
  p.payer_name,
  p.external_ref,
  p.memo,
  p.created_by,
  p.created_at,
  p.updated_at,
  COALESCE(a.allocated, 0) AS allocated,
  p.amount - COALESCE(a.allocated, 0) AS unallocated,
  CASE
    WHEN p.voided_at IS NOT NULL THEN 'voided'
    WHEN COALESCE(a.allocated, 0) = 0 THEN 'unallocated'
    WHEN COALESCE(a.allocated, 0) < p.amount THEN 'partially_allocated'
    ELSE 'fully_allocated'
  END AS allocation_status,
  p.voided_at,
  p.void_reason
FROM public.payments p
LEFT JOIN (
  SELECT payment_id, SUM(amount) AS allocated
  FROM public.payment_allocations
  GROUP BY payment_id
) a ON a.payment_id = p.id;

CREATE OR REPLACE VIEW public.v_payment_open_totals
WITH (security_invoker = true)
AS
SELECT
  tenant_id,
  COUNT(*)::INT AS open_count,
  COALESCE(SUM(unallocated), 0)::BIGINT AS unallocated_total
FROM public.v_payment_balance
WHERE unallocated > 0 AND voided_at IS NULL
GROUP BY tenant_id;

GRANT SELECT ON public.v_payment_balance TO authenticated;
GRANT SELECT ON public.v_payment_open_totals TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. register_payment: idempotency first, JST dates, tenant FOR SHARE,
--    in-transaction demo quota, void-aware idempotency.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.register_payment(
  p_received_at DATE,
  p_amount BIGINT,
  p_method TEXT,
  p_payer_name TEXT,
  p_external_ref TEXT DEFAULT NULL,
  p_memo TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  actor_tenant_id UUID := public.current_tenant_id();
  closed_through DATE;
  existing payments%ROWTYPE;
  inserted payments%ROWTYPE;
  normalized_ref TEXT := NULLIF(TRIM(COALESCE(p_external_ref, '')), '');
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN: producer role or above required';
  END IF;

  IF actor_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT: amount must be positive';
  END IF;

  IF p_method NOT IN ('bank_transfer', 'cash', 'other') THEN
    RAISE EXCEPTION 'INVALID_METHOD: %', p_method;
  END IF;

  IF NULLIF(TRIM(COALESCE(p_payer_name, '')), '') IS NULL THEN
    RAISE EXCEPTION 'INVALID_PAYER: payer name is required';
  END IF;

  IF p_received_at IS NULL OR p_received_at > public.jst_today() THEN
    RAISE EXCEPTION 'INVALID_RECEIVED_DATE: received date must be today or earlier';
  END IF;

  -- DP-05: the idempotency check runs BEFORE the close check, so replaying an
  -- already-registered statement line stays idempotent even after its period
  -- was closed. Voided payments release their ref (a new row may be created).
  IF normalized_ref IS NOT NULL THEN
    SELECT * INTO existing
    FROM payments
    WHERE tenant_id = actor_tenant_id
      AND external_ref = normalized_ref
      AND voided_at IS NULL;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'payment_id', existing.id,
        'payment_no', existing.payment_no,
        'idempotent', TRUE
      );
    END IF;
  END IF;

  -- FOR SHARE serializes against close_payments_through (FOR UPDATE), closing
  -- the race where a registration lands in a period being closed concurrently.
  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = actor_tenant_id
  FOR SHARE;

  -- INV-06: no registrations into a closed period
  IF closed_through IS NOT NULL AND p_received_at <= closed_through THEN
    RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
  END IF;

  -- Quota is consumed inside the same transaction as the write: it rolls back
  -- with a failed mutation and cannot be bypassed by direct RPC calls.
  PERFORM public.assert_demo_quota(
    actor_tenant_id, 'payment.mutate', 1, jsonb_build_object('kind', 'register')
  );

  INSERT INTO payments (
    tenant_id, payment_no, received_at, amount, method,
    payer_name, external_ref, memo, created_by
  )
  VALUES (
    actor_tenant_id,
    'PAY-' || lpad(nextval('payment_no_seq')::TEXT, 6, '0'),
    p_received_at,
    p_amount,
    p_method,
    TRIM(p_payer_name),
    normalized_ref,
    NULLIF(TRIM(COALESCE(p_memo, '')), ''),
    actor_id
  )
  ON CONFLICT (tenant_id, external_ref) WHERE external_ref IS NOT NULL AND voided_at IS NULL
  DO NOTHING
  RETURNING * INTO inserted;

  -- Lost the idempotency race: another transaction inserted the same ref.
  IF inserted.id IS NULL THEN
    SELECT * INTO existing
    FROM payments
    WHERE tenant_id = actor_tenant_id
      AND external_ref = normalized_ref
      AND voided_at IS NULL;

    RETURN jsonb_build_object(
      'payment_id', existing.id,
      'payment_no', existing.payment_no,
      'idempotent', TRUE
    );
  END IF;

  INSERT INTO audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, metadata, "after"
  )
  VALUES (
    NULL,
    actor_tenant_id,
    'added',
    'payment',
    NULL,
    'Registered payment ' || inserted.payment_no || ' (' || inserted.amount || ' ' || inserted.currency || ')',
    actor_id,
    'payment.created',
    'payment',
    inserted.id,
    jsonb_build_object('method', inserted.method, 'external_ref', inserted.external_ref),
    jsonb_build_object(
      'payment_no', inserted.payment_no,
      'received_at', inserted.received_at,
      'amount', inserted.amount,
      'payer_name', inserted.payer_name,
      'memo', inserted.memo
    )
  );

  RETURN jsonb_build_object(
    'payment_id', inserted.id,
    'payment_no', inserted.payment_no,
    'idempotent', FALSE
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. update_payment: tenant-scoped lookup (no existence oracle), lock order
--    tenants -> payments, JST future-date check, voided guard, in-tx quota.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_payment(
  p_payment_id UUID,
  p_payer_name TEXT DEFAULT NULL,
  p_memo TEXT DEFAULT NULL,
  p_received_at DATE DEFAULT NULL,
  p_amount BIGINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target payments%ROWTYPE;
  closed_through DATE;
  allocation_count INT;
  before_state JSONB;
  wants_financial_change BOOLEAN;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN: producer role or above required';
  END IF;

  -- Tenant scoping inside the lookup: a foreign payment id reads as NOT_FOUND
  -- and is never locked. This read is lock-free; tenant_id is immutable.
  SELECT * INTO target
  FROM payments
  WHERE id = p_payment_id
    AND public.can_access_tenant(tenant_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  -- Lock order: tenants (FOR SHARE) -> payments (FOR UPDATE).
  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = target.tenant_id
  FOR SHARE;

  SELECT * INTO target
  FROM payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF target.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'PAYMENT_VOIDED: a voided payment cannot be edited';
  END IF;

  wants_financial_change :=
    (p_received_at IS NOT NULL AND p_received_at <> target.received_at)
    OR (p_amount IS NOT NULL AND p_amount <> target.amount);

  IF wants_financial_change THEN
    SELECT COUNT(*) INTO allocation_count
    FROM payment_allocations
    WHERE payment_id = target.id;

    -- FR-02: amount / received_at are frozen once allocations exist
    IF allocation_count > 0 THEN
      RAISE EXCEPTION 'PAYMENT_HAS_ALLOCATIONS: amount and received date are locked';
    END IF;

    IF p_amount IS NOT NULL AND p_amount <= 0 THEN
      RAISE EXCEPTION 'INVALID_AMOUNT: amount must be positive';
    END IF;

    IF p_received_at IS NOT NULL AND p_received_at > public.jst_today() THEN
      RAISE EXCEPTION 'INVALID_RECEIVED_DATE: received date must be today or earlier';
    END IF;

    -- INV-06: neither the old nor the new date may sit in a closed period
    IF closed_through IS NOT NULL
       AND (target.received_at <= closed_through
            OR COALESCE(p_received_at, target.received_at) <= closed_through) THEN
      RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
    END IF;
  END IF;

  PERFORM public.assert_demo_quota(
    target.tenant_id, 'payment.mutate', 1, jsonb_build_object('kind', 'update')
  );

  before_state := jsonb_build_object(
    'payer_name', target.payer_name,
    'memo', target.memo,
    'received_at', target.received_at,
    'amount', target.amount
  );

  UPDATE payments
  SET payer_name = COALESCE(NULLIF(TRIM(COALESCE(p_payer_name, '')), ''), payer_name),
      memo = CASE WHEN p_memo IS NULL THEN memo ELSE NULLIF(TRIM(p_memo), '') END,
      received_at = COALESCE(p_received_at, received_at),
      amount = COALESCE(p_amount, amount)
  WHERE id = target.id
  RETURNING * INTO target;

  INSERT INTO audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, "before", "after"
  )
  VALUES (
    NULL,
    target.tenant_id,
    'updated',
    'payment',
    NULL,
    'Updated payment ' || target.payment_no,
    actor_id,
    'payment.updated',
    'payment',
    target.id,
    before_state,
    jsonb_build_object(
      'payer_name', target.payer_name,
      'memo', target.memo,
      'received_at', target.received_at,
      'amount', target.amount
    )
  );

  RETURN jsonb_build_object('payment_id', target.id, 'payment_no', target.payment_no);
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. allocate_payment: lock order tenants -> payments -> orders, JST dates,
--    INV-09 (effective_on >= received_at), voided guard, entry cap, quota
--    weighted by entry count.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.allocate_payment(
  p_payment_id UUID,
  p_allocations JSONB,
  p_effective_on DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  payment_row payments%ROWTYPE;
  closed_through DATE;
  effective DATE;
  entry JSONB;
  entry_order_id UUID;
  entry_amount BIGINT;
  order_ids UUID[] := '{}';
  amounts BIGINT[] := '{}';
  requested_total BIGINT := 0;
  already_allocated BIGINT;
  order_row orders%ROWTYPE;
  order_paid BIGINT;
  idx INT;
  inserted_ids UUID[] := '{}';
  inserted_id UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN: producer role or above required';
  END IF;

  IF p_allocations IS NULL OR jsonb_typeof(p_allocations) <> 'array' OR jsonb_array_length(p_allocations) = 0 THEN
    RAISE EXCEPTION 'INVALID_ALLOCATIONS: non-empty array required';
  END IF;

  IF jsonb_array_length(p_allocations) > 50 THEN
    RAISE EXCEPTION 'INVALID_ALLOCATIONS: at most 50 entries per call';
  END IF;

  FOR entry IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    BEGIN
      entry_order_id := (entry->>'order_id')::UUID;
      entry_amount := (entry->>'amount')::BIGINT;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'INVALID_ALLOCATIONS: order_id/amount malformed';
    END;

    IF entry_order_id IS NULL OR entry_amount IS NULL OR entry_amount <= 0 THEN
      RAISE EXCEPTION 'INVALID_ALLOCATIONS: amount must be positive';
    END IF;

    IF entry_order_id = ANY(order_ids) THEN
      RAISE EXCEPTION 'DUPLICATE_ORDER: % appears twice', entry_order_id;
    END IF;

    order_ids := order_ids || entry_order_id;
    amounts := amounts || entry_amount;
    requested_total := requested_total + entry_amount;
  END LOOP;

  -- Tenant-scoped, lock-free discovery read (tenant_id is immutable): a
  -- foreign payment id reads as NOT_FOUND and is never locked.
  SELECT * INTO payment_row
  FROM payments
  WHERE id = p_payment_id
    AND public.can_access_tenant(tenant_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  -- Lock order: tenants (FOR SHARE) -> payments (FOR UPDATE) -> orders
  -- (FOR UPDATE, ordered by id). The tenant share lock serializes against a
  -- concurrent close; the payment lock is what makes INV-01 hold (E-06).
  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = payment_row.tenant_id
  FOR SHARE;

  SELECT * INTO payment_row
  FROM payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF payment_row.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'PAYMENT_VOIDED: a voided payment cannot be allocated';
  END IF;

  effective := COALESCE(p_effective_on, public.jst_today());

  -- INV-07: allocations land after the close date, not in the future
  IF closed_through IS NOT NULL AND effective <= closed_through THEN
    RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
  END IF;

  IF effective > public.jst_today() THEN
    RAISE EXCEPTION 'INVALID_EFFECTIVE_DATE: future date not allowed';
  END IF;

  -- INV-09: money cannot be applied before it arrived
  IF effective < payment_row.received_at THEN
    RAISE EXCEPTION 'EFFECTIVE_BEFORE_RECEIVED: allocation date precedes received date %', payment_row.received_at;
  END IF;

  -- INV-01: total allocated never exceeds the payment amount
  SELECT COALESCE(SUM(amount), 0) INTO already_allocated
  FROM payment_allocations
  WHERE payment_id = payment_row.id;

  IF already_allocated + requested_total > payment_row.amount THEN
    RAISE EXCEPTION 'PAYMENT_OVERALLOCATED: unallocated=%',
      payment_row.amount - already_allocated;
  END IF;

  PERFORM public.assert_demo_quota(
    payment_row.tenant_id, 'payment.mutate', array_length(order_ids, 1),
    jsonb_build_object('kind', 'allocate')
  );

  FOR order_row IN
    SELECT * FROM orders
    WHERE id = ANY(order_ids) AND deleted_at IS NULL
    ORDER BY id
    FOR UPDATE
  LOOP
    IF order_row.tenant_id <> payment_row.tenant_id THEN
      RAISE EXCEPTION 'ORDER_NOT_FOUND: %', order_row.id;
    END IF;

    idx := array_position(order_ids, order_row.id);

    SELECT COALESCE(SUM(amount), 0) INTO order_paid
    FROM payment_allocations
    WHERE order_id = order_row.id;

    -- INV-03: paid never exceeds the order total
    IF order_paid + amounts[idx] > order_row.total_amount THEN
      RAISE EXCEPTION 'ORDER_OVERPAID: order_no=% outstanding=%',
        order_row.order_no, order_row.total_amount - order_paid;
    END IF;

    INSERT INTO payment_allocations (
      tenant_id, payment_id, order_id, amount, effective_on, created_by
    )
    VALUES (
      payment_row.tenant_id, payment_row.id, order_row.id, amounts[idx], effective, actor_id
    )
    RETURNING id INTO inserted_id;

    inserted_ids := inserted_ids || inserted_id;

    INSERT INTO audit_logs (
      order_id, tenant_id, action, entry_type, target_order_no, details,
      actor_user_id, event_name, entity_type, entity_id, metadata
    )
    VALUES (
      order_row.id,
      payment_row.tenant_id,
      'added',
      'allocation',
      order_row.order_no,
      'Allocated ' || amounts[idx] || ' ' || payment_row.currency
        || ' from ' || payment_row.payment_no || ' to ' || order_row.order_no,
      actor_id,
      'allocation.created',
      'payment_allocation',
      inserted_id,
      jsonb_build_object(
        'payment_id', payment_row.id,
        'payment_no', payment_row.payment_no,
        'amount', amounts[idx],
        'effective_on', effective
      )
    );
  END LOOP;

  -- Any requested order missing after the locking query means it does not
  -- exist, is deleted, or belongs to another tenant.
  IF COALESCE(array_length(inserted_ids, 1), 0) <> COALESCE(array_length(order_ids, 1), 0) THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  RETURN jsonb_build_object(
    'payment_id', payment_row.id,
    'payment_no', payment_row.payment_no,
    'allocated', already_allocated + requested_total,
    'unallocated', payment_row.amount - already_allocated - requested_total,
    'allocation_ids', to_jsonb(inserted_ids)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. reverse_allocation: same lock order, JST close check, tenant-scoped
--    lookup, in-tx quota.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reverse_allocation(
  p_allocation_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  actor_role TEXT := public.current_user_role();
  target payment_allocations%ROWTYPE;
  payment_row payments%ROWTYPE;
  order_row orders%ROWTYPE;
  closed_through DATE;
  reversed_so_far BIGINT;
  remaining BIGINT;
  is_self_reversal BOOLEAN;
  inserted_id UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('manager', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN: manager role or above required';
  END IF;

  IF NULLIF(TRIM(COALESCE(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'INVALID_REASON: reason is required';
  END IF;

  SELECT * INTO target
  FROM payment_allocations
  WHERE id = p_allocation_id
    AND public.can_access_tenant(tenant_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ALLOCATION_NOT_FOUND';
  END IF;

  -- Only positive allocations can be reversed; a reversal row itself cannot.
  IF target.amount <= 0 THEN
    RAISE EXCEPTION 'REVERSAL_TARGET_INVALID: cannot reverse a reversal';
  END IF;

  -- DP-06 / E-04: no self-reversal, admin excepted but recorded.
  is_self_reversal := target.created_by = actor_id;
  IF is_self_reversal AND actor_role <> 'admin' THEN
    RAISE EXCEPTION 'SELF_REVERSAL_FORBIDDEN: ask an approver to reverse';
  END IF;

  -- Lock order: tenants (FOR SHARE) -> payments -> orders, matching
  -- allocate_payment so the RPCs serialize instead of deadlocking.
  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = target.tenant_id
  FOR SHARE;

  SELECT * INTO payment_row
  FROM payments
  WHERE id = target.payment_id
  FOR UPDATE;

  SELECT * INTO order_row
  FROM orders
  WHERE id = target.order_id
  FOR UPDATE;

  -- INV-07: the reversal lands today (JST); today must be outside the closed
  -- period.
  IF closed_through IS NOT NULL AND public.jst_today() <= closed_through THEN
    RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
  END IF;

  -- INV-05 / E-03: reverse only what is still standing on this allocation.
  SELECT COALESCE(SUM(amount), 0) INTO reversed_so_far
  FROM payment_allocations
  WHERE reverses_allocation_id = target.id;

  remaining := target.amount + reversed_so_far;
  IF remaining <= 0 THEN
    RAISE EXCEPTION 'ALREADY_REVERSED';
  END IF;

  PERFORM public.assert_demo_quota(
    target.tenant_id, 'payment.mutate', 1, jsonb_build_object('kind', 'reverse')
  );

  INSERT INTO payment_allocations (
    tenant_id, payment_id, order_id, amount, effective_on,
    reverses_allocation_id, reason, created_by
  )
  VALUES (
    target.tenant_id, target.payment_id, target.order_id, -remaining, public.jst_today(),
    target.id, TRIM(p_reason), actor_id
  )
  RETURNING id INTO inserted_id;

  INSERT INTO audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, metadata
  )
  VALUES (
    order_row.id,
    target.tenant_id,
    'added',
    'allocation',
    order_row.order_no,
    'Reversed allocation of ' || remaining || ' ' || payment_row.currency
      || ' on ' || order_row.order_no || ' (' || payment_row.payment_no || ')',
    actor_id,
    'allocation.reversed',
    'payment_allocation',
    inserted_id,
    jsonb_build_object(
      'payment_id', payment_row.id,
      'payment_no', payment_row.payment_no,
      'reversed_allocation_id', target.id,
      'amount', -remaining,
      'reason', TRIM(p_reason),
      'self_reversal', is_self_reversal
    )
  );

  RETURN jsonb_build_object(
    'reversal_id', inserted_id,
    'reversed_amount', remaining,
    'payment_id', payment_row.id,
    'payment_no', payment_row.payment_no,
    'self_reversal', is_self_reversal
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 9. close_payments_through: JST "today", in-tx quota. Keeps the tenant row
--    FOR UPDATE so it serializes against every writer's FOR SHARE.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.close_payments_through(
  p_through DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  actor_tenant_id UUID := public.current_tenant_id();
  previous DATE;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('manager', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN: manager role or above required';
  END IF;

  IF actor_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;

  IF p_through IS NULL OR p_through >= public.jst_today() THEN
    RAISE EXCEPTION 'INVALID_CLOSE_DATE: must be before today';
  END IF;

  SELECT payments_closed_through INTO previous
  FROM tenants
  WHERE id = actor_tenant_id
  FOR UPDATE;

  IF previous IS NOT NULL AND p_through <= previous THEN
    RAISE EXCEPTION 'INVALID_CLOSE_DATE: close date only moves forward (currently %)', previous;
  END IF;

  PERFORM public.assert_demo_quota(
    actor_tenant_id, 'payment.mutate', 1, jsonb_build_object('kind', 'close')
  );

  UPDATE tenants
  SET payments_closed_through = p_through
  WHERE id = actor_tenant_id;

  INSERT INTO audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, "before", "after"
  )
  VALUES (
    NULL,
    actor_tenant_id,
    'updated',
    'payment',
    NULL,
    'Closed payment period through ' || p_through,
    actor_id,
    'payment.period_closed',
    'tenant',
    actor_tenant_id,
    jsonb_build_object('payments_closed_through', previous),
    jsonb_build_object('payments_closed_through', p_through)
  );

  RETURN jsonb_build_object('closed_through', p_through, 'previous', previous);
END;
$$;

-- ---------------------------------------------------------------------------
-- 10. void_payment: disposes of a mis-registered payment. Manager or above
--     (same duty split as reversal: producers register, managers dispose).
--     Requires zero net allocations and an open period; releases external_ref.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.void_payment(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target payments%ROWTYPE;
  closed_through DATE;
  net_allocated BIGINT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('manager', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN: manager role or above required';
  END IF;

  IF NULLIF(TRIM(COALESCE(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'INVALID_REASON: reason is required';
  END IF;

  SELECT * INTO target
  FROM payments
  WHERE id = p_payment_id
    AND public.can_access_tenant(tenant_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  -- Lock order: tenants (FOR SHARE) -> payments (FOR UPDATE).
  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = target.tenant_id
  FOR SHARE;

  SELECT * INTO target
  FROM payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF target.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_VOIDED';
  END IF;

  -- A payment inside a closed period is settled; it cannot be voided.
  IF closed_through IS NOT NULL AND target.received_at <= closed_through THEN
    RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO net_allocated
  FROM payment_allocations
  WHERE payment_id = target.id;

  IF net_allocated <> 0 THEN
    RAISE EXCEPTION 'VOID_HAS_ALLOCATIONS: net allocated=%', net_allocated;
  END IF;

  PERFORM public.assert_demo_quota(
    target.tenant_id, 'payment.mutate', 1, jsonb_build_object('kind', 'void')
  );

  UPDATE payments
  SET voided_at = NOW(),
      void_reason = TRIM(p_reason),
      voided_by = actor_id
  WHERE id = target.id
  RETURNING * INTO target;

  INSERT INTO audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, "before", "after"
  )
  VALUES (
    NULL,
    target.tenant_id,
    'updated',
    'payment',
    NULL,
    'Voided payment ' || target.payment_no || ' (' || target.amount || ' ' || target.currency || ')',
    actor_id,
    'payment.voided',
    'payment',
    target.id,
    jsonb_build_object('voided_at', NULL),
    jsonb_build_object(
      'voided_at', target.voided_at,
      'void_reason', target.void_reason,
      'amount', target.amount,
      'external_ref', target.external_ref
    )
  );

  RETURN jsonb_build_object(
    'payment_id', target.id,
    'payment_no', target.payment_no,
    'voided_at', target.voided_at
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 11. set_order_amount: order totals are maintainable in-app. INV-08: the
--     total may never drop below the net allocated amount.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_order_amount(
  p_order_id UUID,
  p_amount BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  order_row orders%ROWTYPE;
  net_paid BIGINT;
  previous_amount BIGINT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN: producer role or above required';
  END IF;

  IF p_amount IS NULL OR p_amount < 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT: amount must be zero or positive';
  END IF;

  SELECT * INTO order_row
  FROM orders
  WHERE id = p_order_id
    AND deleted_at IS NULL
    AND public.can_access_tenant(tenant_id)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  -- INV-08: the order lock serializes against allocate_payment's order lock,
  -- so the total can never be lowered under the net allocated amount.
  SELECT COALESCE(SUM(amount), 0) INTO net_paid
  FROM payment_allocations
  WHERE order_id = order_row.id;

  IF p_amount < net_paid THEN
    RAISE EXCEPTION 'AMOUNT_BELOW_PAID: paid=%', net_paid;
  END IF;

  IF p_amount = order_row.total_amount THEN
    RETURN jsonb_build_object(
      'order_id', order_row.id,
      'order_no', order_row.order_no,
      'total_amount', order_row.total_amount
    );
  END IF;

  PERFORM public.assert_demo_quota(
    order_row.tenant_id, 'order.mutate', 1, jsonb_build_object('kind', 'set_amount')
  );

  previous_amount := order_row.total_amount;

  UPDATE orders
  SET total_amount = p_amount
  WHERE id = order_row.id
  RETURNING * INTO order_row;

  INSERT INTO audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, "before", "after"
  )
  VALUES (
    order_row.id,
    order_row.tenant_id,
    'updated',
    'order',
    order_row.order_no,
    'Changed order total of ' || order_row.order_no || ' to ' || p_amount,
    actor_id,
    'order.amount_updated',
    'order',
    order_row.id,
    jsonb_build_object('total_amount', previous_amount),
    jsonb_build_object('total_amount', order_row.total_amount)
  );

  RETURN jsonb_build_object(
    'order_id', order_row.id,
    'order_no', order_row.order_no,
    'total_amount', order_row.total_amount
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 12. Grants
-- ---------------------------------------------------------------------------

REVOKE EXECUTE ON FUNCTION public.void_payment(UUID, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_order_amount(UUID, BIGINT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.void_payment(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_order_amount(UUID, BIGINT) TO authenticated;

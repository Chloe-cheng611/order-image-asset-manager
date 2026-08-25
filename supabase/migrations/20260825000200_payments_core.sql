-- Payment management Phase 1 (docs/basic-design_payment-management.md).
-- payments + append-only payment_allocations, derived balance views, RLS
-- (direct SELECT only; all writes via SECURITY DEFINER RPCs per DP-08),
-- and audit_logs extension for tenant-scoped payment events.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.payment_no_seq;

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id),
  payment_no TEXT NOT NULL,
  received_at DATE NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'JPY',
  method TEXT NOT NULL CHECK (method IN ('bank_transfer', 'cash', 'other')),
  payer_name TEXT NOT NULL CHECK (length(trim(payer_name)) > 0),
  external_ref TEXT,
  memo TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, payment_no)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_tenant_external_ref
ON public.payments(tenant_id, external_ref)
WHERE external_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_tenant_received
ON public.payments(tenant_id, received_at DESC);

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at
BEFORE UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Append-only ledger (DP-01): positive rows allocate, negative rows reverse.
CREATE TABLE IF NOT EXISTS public.payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id),
  payment_id UUID NOT NULL REFERENCES public.payments(id),
  order_id UUID NOT NULL REFERENCES public.orders(id),
  amount BIGINT NOT NULL CHECK (amount <> 0),
  effective_on DATE NOT NULL,
  reverses_allocation_id UUID REFERENCES public.payment_allocations(id),
  reason TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((reverses_allocation_id IS NULL) = (amount > 0)),
  CHECK (reverses_allocation_id IS NULL OR length(trim(coalesce(reason, ''))) > 0)
);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment
ON public.payment_allocations(payment_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_order
ON public.payment_allocations(order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_reverses
ON public.payment_allocations(reverses_allocation_id)
WHERE reverses_allocation_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. RLS: direct access is SELECT-only within the tenant (DP-01 / DP-08)
-- ---------------------------------------------------------------------------

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.payments FROM anon, authenticated;
REVOKE ALL ON public.payment_allocations FROM anon, authenticated;
GRANT SELECT ON public.payments TO authenticated;
GRANT SELECT ON public.payment_allocations TO authenticated;

DROP POLICY IF EXISTS payments_select_member ON public.payments;
CREATE POLICY payments_select_member
ON public.payments FOR SELECT
TO authenticated
USING (public.can_access_tenant(tenant_id));

DROP POLICY IF EXISTS payment_allocations_select_member ON public.payment_allocations;
CREATE POLICY payment_allocations_select_member
ON public.payment_allocations FOR SELECT
TO authenticated
USING (public.can_access_tenant(tenant_id));

-- ---------------------------------------------------------------------------
-- 3. Derived views (DP-02 / DP-03): balances are computed, never stored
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
    WHEN COALESCE(a.allocated, 0) = 0 THEN 'unallocated'
    WHEN COALESCE(a.allocated, 0) < p.amount THEN 'partially_allocated'
    ELSE 'fully_allocated'
  END AS allocation_status
FROM public.payments p
LEFT JOIN (
  SELECT payment_id, SUM(amount) AS allocated
  FROM public.payment_allocations
  GROUP BY payment_id
) a ON a.payment_id = p.id;

CREATE OR REPLACE VIEW public.v_order_payment_summary
WITH (security_invoker = true)
AS
SELECT
  o.id AS order_id,
  o.tenant_id,
  o.order_no,
  o.title,
  o.total_amount AS order_total,
  COALESCE(a.paid, 0) AS paid,
  o.total_amount - COALESCE(a.paid, 0) AS outstanding
FROM public.orders o
LEFT JOIN (
  SELECT order_id, SUM(amount) AS paid
  FROM public.payment_allocations
  GROUP BY order_id
) a ON a.order_id = o.id
WHERE o.deleted_at IS NULL;

GRANT SELECT ON public.v_payment_balance TO authenticated;
GRANT SELECT ON public.v_order_payment_summary TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. audit_logs extension: payment events are tenant-scoped, not always
--    order-scoped, so order_id / target_order_no become nullable and rows
--    carry tenant_id for RLS scoping.
-- ---------------------------------------------------------------------------

ALTER TABLE public.audit_logs
ALTER COLUMN order_id DROP NOT NULL;

ALTER TABLE public.audit_logs
ALTER COLUMN target_order_no DROP NOT NULL;

ALTER TABLE public.audit_logs
ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created
ON public.audit_logs(tenant_id, created_at DESC)
WHERE tenant_id IS NOT NULL;

ALTER TABLE public.audit_logs
DROP CONSTRAINT IF EXISTS audit_logs_entry_type_check;

ALTER TABLE public.audit_logs
ADD CONSTRAINT audit_logs_entry_type_check
CHECK (entry_type IN ('link', 'tag', 'candidate', 'asset', 'order', 'review', 'comment', 'payment', 'allocation'));

DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select
ON public.audit_logs FOR SELECT
TO authenticated
USING (
  (order_id IS NOT NULL AND public.can_access_order(order_id))
  OR (order_id IS NULL AND tenant_id IS NOT NULL AND public.can_access_tenant(tenant_id))
);

DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
CREATE POLICY audit_logs_insert
ON public.audit_logs FOR INSERT
TO authenticated
WITH CHECK (
  (
    (order_id IS NOT NULL AND public.can_access_order(order_id))
    OR (order_id IS NULL AND tenant_id IS NOT NULL AND public.can_access_tenant(tenant_id))
  )
  AND (actor_user_id = auth.uid() OR actor_user_id IS NULL)
);

-- ---------------------------------------------------------------------------
-- 5. Demo guard: payment mutations share the daily quota mechanism
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.demo_quota_limit_key(p_action TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_action
    WHEN 'asset.upload' THEN 'upload_per_day'
    WHEN 'asset.upload_bytes' THEN 'upload_bytes_per_day'
    WHEN 'asset.update_metadata' THEN 'asset_metadata_per_day'
    WHEN 'asset.set_hero' THEN 'hero_mutation_per_day'
    WHEN 'asset.review' THEN 'review_per_day'
    WHEN 'review.submit' THEN 'review_per_day'
    WHEN 'link.mutate' THEN 'link_mutation_per_day'
    WHEN 'candidate.resolve' THEN 'candidate_mutation_per_day'
    WHEN 'order.mutate' THEN 'order_mutation_per_day'
    WHEN 'asset.delete' THEN 'asset_delete_per_day'
    WHEN 'payment.mutate' THEN 'payment_mutation_per_day'
    ELSE p_action || '_per_day'
  END;
$$;

UPDATE public.tenants
SET demo_limits = demo_limits || jsonb_build_object('payment_mutation_per_day', 30)
WHERE is_demo = TRUE
  AND (demo_limits->>'payment_mutation_per_day') IS NULL;

-- ---------------------------------------------------------------------------
-- 6. RPCs (DP-08): role check -> row locks -> invariant checks -> write ->
--    audit, all in one transaction. Error messages carry stable prefixes the
--    app layer maps to localized copy.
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

  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = actor_tenant_id;

  -- INV-06: no registrations into a closed period
  IF closed_through IS NOT NULL AND p_received_at <= closed_through THEN
    RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
  END IF;

  -- DP-05: idempotent registration on (tenant_id, external_ref)
  IF normalized_ref IS NOT NULL THEN
    SELECT * INTO existing
    FROM payments
    WHERE tenant_id = actor_tenant_id
      AND external_ref = normalized_ref;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'payment_id', existing.id,
        'payment_no', existing.payment_no,
        'idempotent', TRUE
      );
    END IF;
  END IF;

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
  ON CONFLICT (tenant_id, external_ref) WHERE external_ref IS NOT NULL
  DO NOTHING
  RETURNING * INTO inserted;

  -- Lost the idempotency race: another transaction inserted the same ref.
  IF inserted.id IS NULL THEN
    SELECT * INTO existing
    FROM payments
    WHERE tenant_id = actor_tenant_id
      AND external_ref = normalized_ref;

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

  SELECT * INTO target
  FROM payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  IF NOT public.can_access_tenant(target.tenant_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: tenant access denied';
  END IF;

  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = target.tenant_id;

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

    -- INV-06: neither the old nor the new date may sit in a closed period
    IF closed_through IS NOT NULL
       AND (target.received_at <= closed_through
            OR COALESCE(p_received_at, target.received_at) <= closed_through) THEN
      RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
    END IF;
  END IF;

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

CREATE OR REPLACE FUNCTION public.allocate_payment(
  p_payment_id UUID,
  p_allocations JSONB,
  p_effective_on DATE DEFAULT CURRENT_DATE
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

  -- Lock the payment first; every allocation for this payment serializes here,
  -- which is what makes INV-01 hold under concurrency (E-06).
  SELECT * INTO payment_row
  FROM payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  IF NOT public.can_access_tenant(payment_row.tenant_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: tenant access denied';
  END IF;

  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = payment_row.tenant_id;

  -- INV-07: allocations may only land after the close date, not in the future
  IF closed_through IS NOT NULL AND p_effective_on <= closed_through THEN
    RAISE EXCEPTION 'PERIOD_CLOSED: closed through %', closed_through;
  END IF;

  IF p_effective_on > CURRENT_DATE THEN
    RAISE EXCEPTION 'INVALID_EFFECTIVE_DATE: future date not allowed';
  END IF;

  -- INV-01: total allocated never exceeds the payment amount
  SELECT COALESCE(SUM(amount), 0) INTO already_allocated
  FROM payment_allocations
  WHERE payment_id = payment_row.id;

  IF already_allocated + requested_total > payment_row.amount THEN
    RAISE EXCEPTION 'PAYMENT_OVERALLOCATED: unallocated=%',
      payment_row.amount - already_allocated;
  END IF;

  -- Lock target orders in a deterministic order to avoid deadlocks, then
  -- verify INV-03 per order.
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
      payment_row.tenant_id, payment_row.id, order_row.id, amounts[idx], p_effective_on, actor_id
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
        'effective_on', p_effective_on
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

REVOKE EXECUTE ON FUNCTION public.register_payment(DATE, BIGINT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_payment(UUID, TEXT, TEXT, DATE, BIGINT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.allocate_payment(UUID, JSONB, DATE) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.register_payment(DATE, BIGINT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_payment(UUID, TEXT, TEXT, DATE, BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.allocate_payment(UUID, JSONB, DATE) TO authenticated;

-- Payment management Phase 2 (docs/basic-design_payment-management.md):
-- reversal of allocations (DP-01 / DP-06) and the monthly close (DP-07).
-- Same discipline as Phase 1: SECURITY DEFINER RPCs, role check -> row locks
-- -> invariant checks -> append-only write -> audit, in one transaction.

-- Reverses the remaining amount of one allocation by appending a negative
-- ledger row. Segregation of duties (DP-06): manager or above only, and the
-- creator of an allocation may not reverse it themselves — except admin,
-- whose self-reversal is allowed but flagged in the audit log (E-04).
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
  WHERE id = p_allocation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ALLOCATION_NOT_FOUND';
  END IF;

  IF NOT public.can_access_tenant(target.tenant_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: tenant access denied';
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

  -- Lock ordering matches allocate_payment (payment first, then order) so the
  -- two RPCs serialize instead of deadlocking.
  SELECT * INTO payment_row
  FROM payments
  WHERE id = target.payment_id
  FOR UPDATE;

  SELECT * INTO order_row
  FROM orders
  WHERE id = target.order_id
  FOR UPDATE;

  SELECT t.payments_closed_through INTO closed_through
  FROM tenants t
  WHERE t.id = target.tenant_id;

  -- INV-07: the reversal lands today; today must be outside the closed period.
  IF closed_through IS NOT NULL AND CURRENT_DATE <= closed_through THEN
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

  INSERT INTO payment_allocations (
    tenant_id, payment_id, order_id, amount, effective_on,
    reverses_allocation_id, reason, created_by
  )
  VALUES (
    target.tenant_id, target.payment_id, target.order_id, -remaining, CURRENT_DATE,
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

-- Monthly close (DP-07): a single, monotonically advancing close date per
-- tenant. Only dates strictly before today are accepted so the demo tenant can
-- never lock itself out of the current day.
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

  IF p_through IS NULL OR p_through >= CURRENT_DATE THEN
    RAISE EXCEPTION 'INVALID_CLOSE_DATE: must be before today';
  END IF;

  SELECT payments_closed_through INTO previous
  FROM tenants
  WHERE id = actor_tenant_id
  FOR UPDATE;

  IF previous IS NOT NULL AND p_through <= previous THEN
    RAISE EXCEPTION 'INVALID_CLOSE_DATE: close date only moves forward (currently %)', previous;
  END IF;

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

REVOKE EXECUTE ON FUNCTION public.reverse_allocation(UUID, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.close_payments_through(DATE) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.reverse_allocation(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_payments_through(DATE) TO authenticated;

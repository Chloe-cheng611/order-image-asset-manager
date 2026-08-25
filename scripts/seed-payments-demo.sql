-- Payment demo seed for the portfolio demo tenant.
-- Paste the WHOLE file into the Supabase SQL editor and run it once.
-- Re-runnable: it wipes existing payments of the demo tenant first.
--
-- Scenarios covered (docs/basic-design_payment-management.md):
--   P1  まとめ入金   one bank transfer fully covering three orders
--   P2  分割入金 1/2  first installment for one order
--   P3  分割入金 2/2  second installment completing the same order
--   P4  過入金       payment exceeds the order total; excess stays unallocated
--   P5  前受金       fresh advance payment, nothing allocated yet
--   P6  反対充当     allocated to the wrong order, reversed with reason, re-allocated
--   P7  一部充当     partial allocation, remainder open
--   P8  現金入金     tiny cash top-up covering a bank-fee shortfall
--   P9  滞留前受金   aged unallocated advance (70 days old)
--   P10 相殺         offset settlement via method "other"
-- Payer names intentionally include bank-style katakana, corp markers,
-- individuals, overseas names, and a name that mismatches the customer.

CREATE FUNCTION pg_temp.seed_payment(
  p_tenant UUID,
  p_received DATE,
  p_amount BIGINT,
  p_method TEXT,
  p_payer TEXT,
  p_ref TEXT,
  p_memo TEXT,
  p_actor UUID,
  p_created TIMESTAMPTZ
) RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_id UUID;
  v_no TEXT := 'PAY-' || lpad(nextval('public.payment_no_seq')::TEXT, 6, '0');
BEGIN
  INSERT INTO public.payments (
    tenant_id, payment_no, received_at, amount, method,
    payer_name, external_ref, memo, created_by, created_at, updated_at
  )
  VALUES (p_tenant, v_no, p_received, p_amount, p_method, p_payer, p_ref, p_memo, p_actor, p_created, p_created)
  RETURNING id INTO v_id;

  INSERT INTO public.audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, metadata, "after", created_at
  )
  VALUES (
    NULL, p_tenant, 'added', 'payment', NULL,
    'Registered payment ' || v_no || ' (' || p_amount || ' JPY)',
    p_actor, 'payment.created', 'payment', v_id,
    jsonb_build_object('method', p_method, 'external_ref', p_ref),
    jsonb_build_object('payment_no', v_no, 'received_at', p_received, 'amount', p_amount, 'payer_name', p_payer),
    p_created
  );

  RETURN v_id;
END;
$$;

CREATE FUNCTION pg_temp.seed_alloc(
  p_tenant UUID,
  p_payment UUID,
  p_order UUID,
  p_amount BIGINT,
  p_effective DATE,
  p_reverses UUID,
  p_reason TEXT,
  p_actor UUID,
  p_created TIMESTAMPTZ
) RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_id UUID;
  v_payment_no TEXT;
  v_order_no TEXT;
BEGIN
  SELECT payment_no INTO v_payment_no FROM public.payments WHERE id = p_payment;
  SELECT order_no INTO v_order_no FROM public.orders WHERE id = p_order;

  INSERT INTO public.payment_allocations (
    tenant_id, payment_id, order_id, amount, effective_on,
    reverses_allocation_id, reason, created_by, created_at
  )
  VALUES (p_tenant, p_payment, p_order, p_amount, p_effective, p_reverses, p_reason, p_actor, p_created)
  RETURNING id INTO v_id;

  INSERT INTO public.audit_logs (
    order_id, tenant_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, metadata, created_at
  )
  VALUES (
    p_order, p_tenant, 'added', 'allocation', v_order_no,
    CASE WHEN p_amount < 0
      THEN 'Reversed allocation of ' || (-p_amount) || ' JPY on ' || v_order_no || ' (' || v_payment_no || ')'
      ELSE 'Allocated ' || p_amount || ' JPY from ' || v_payment_no || ' to ' || v_order_no
    END,
    p_actor,
    CASE WHEN p_amount < 0 THEN 'allocation.reversed' ELSE 'allocation.created' END,
    'payment_allocation', v_id,
    jsonb_build_object('payment_no', v_payment_no, 'amount', p_amount, 'reason', p_reason,
                       'self_reversal', FALSE),
    p_created
  );

  RETURN v_id;
END;
$$;

DO $$
DECLARE
  v_tenant UUID := '00000000-0000-4000-8000-000000000001';
  v_producer UUID;
  v_manager UUID;
  o_id UUID[];
  o_no TEXT[];
  o_amt BIGINT[];
  v_count INT;
  p1 UUID; p2 UUID; p3 UUID; p4 UUID; p5 UUID;
  p6 UUID; p7 UUID; p8 UUID; p9 UUID; p10 UUID;
  a_wrong UUID;
  x BIGINT;
  split1 BIGINT;
  part7_amt BIGINT;
  part7_alloc BIGINT;
BEGIN
  -- Actors: producer registers/allocates, manager reverses (DP-06 flavour).
  SELECT id INTO v_producer FROM public.profiles
  WHERE tenant_id = v_tenant AND is_active AND role = 'producer' LIMIT 1;
  IF v_producer IS NULL THEN
    SELECT id INTO v_producer FROM public.profiles
    WHERE tenant_id = v_tenant AND is_active AND role IN ('manager', 'admin')
    ORDER BY role LIMIT 1;
  END IF;
  SELECT id INTO v_manager FROM public.profiles
  WHERE tenant_id = v_tenant AND is_active AND role IN ('manager', 'admin')
  ORDER BY role DESC LIMIT 1;
  v_manager := COALESCE(v_manager, v_producer);

  IF v_producer IS NULL THEN
    RAISE EXCEPTION 'No active profile in demo tenant %; run demo setup first', v_tenant;
  END IF;

  -- Eight orders to weave the stories around.
  SELECT array_agg(id), array_agg(order_no), array_agg(total_amount), count(*)
  INTO o_id, o_no, o_amt, v_count
  FROM (
    SELECT id, order_no, total_amount
    FROM public.orders
    WHERE tenant_id = v_tenant AND deleted_at IS NULL AND total_amount >= 50000
    ORDER BY order_no
    LIMIT 8
  ) picked;

  IF v_count < 8 THEN
    RAISE EXCEPTION 'Need at least 8 demo orders (found %); run npm run demo:seed:professional first', v_count;
  END IF;

  -- Re-runnable: wipe demo-tenant payment data and its audit trail.
  DELETE FROM public.audit_logs WHERE tenant_id = v_tenant AND entry_type IN ('payment', 'allocation');
  DELETE FROM public.payment_allocations WHERE tenant_id = v_tenant;
  DELETE FROM public.payments WHERE tenant_id = v_tenant;

  -- P1 まとめ入金: one transfer fully covering orders 1-3.
  p1 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 45, o_amt[1] + o_amt[2] + o_amt[3], 'bank_transfer',
    'カ）ミヤビツウシヨウ', 'FB-' || to_char(CURRENT_DATE - 45, 'YYYYMMDD') || '-0113',
    '3件分まとめ入金（' || o_no[1] || ' / ' || o_no[2] || ' / ' || o_no[3] || '）',
    v_producer, (CURRENT_DATE - 45)::TIMESTAMPTZ + INTERVAL '9 hours 42 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p1, o_id[1], o_amt[1], CURRENT_DATE - 44, NULL, NULL,
    v_producer, (CURRENT_DATE - 44)::TIMESTAMPTZ + INTERVAL '10 hours 5 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p1, o_id[2], o_amt[2], CURRENT_DATE - 44, NULL, NULL,
    v_producer, (CURRENT_DATE - 44)::TIMESTAMPTZ + INTERVAL '10 hours 6 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p1, o_id[3], o_amt[3], CURRENT_DATE - 44, NULL, NULL,
    v_producer, (CURRENT_DATE - 44)::TIMESTAMPTZ + INTERVAL '10 hours 7 minutes');

  -- P2 + P3 分割入金: order 4 paid in two installments.
  split1 := (o_amt[4] * 6 / 10 / 1000) * 1000;
  p2 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 38, split1, 'bank_transfer',
    'ホシノインダストリー（カ', 'FB-' || to_char(CURRENT_DATE - 38, 'YYYYMMDD') || '-0207',
    '分割入金 1回目/全2回', v_producer,
    (CURRENT_DATE - 38)::TIMESTAMPTZ + INTERVAL '11 hours 12 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p2, o_id[4], split1, CURRENT_DATE - 37, NULL, NULL,
    v_producer, (CURRENT_DATE - 37)::TIMESTAMPTZ + INTERVAL '9 hours 31 minutes');

  p3 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 20, o_amt[4] - split1, 'bank_transfer',
    'ホシノインダストリー（カ', 'FB-' || to_char(CURRENT_DATE - 20, 'YYYYMMDD') || '-0555',
    '残金入金 2回目/全2回。これで完済。', v_producer,
    (CURRENT_DATE - 20)::TIMESTAMPTZ + INTERVAL '14 hours 3 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p3, o_id[4], o_amt[4] - split1, CURRENT_DATE - 19, NULL, NULL,
    v_producer, (CURRENT_DATE - 19)::TIMESTAMPTZ + INTERVAL '9 hours 55 minutes');

  -- P4 過入金: exceeds order 5 by 150,000; the excess stays unallocated (E-01 story).
  p4 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 15, o_amt[5] + 150000, 'bank_transfer',
    '㈱北野リテール', 'FB-' || to_char(CURRENT_DATE - 15, 'YYYYMMDD') || '-0402',
    '受注額を150,000円超過。超過分は次回受注確定後に充当予定（前受扱い）。',
    v_producer, (CURRENT_DATE - 15)::TIMESTAMPTZ + INTERVAL '10 hours 48 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p4, o_id[5], o_amt[5], CURRENT_DATE - 14, NULL, NULL,
    v_producer, (CURRENT_DATE - 14)::TIMESTAMPTZ + INTERVAL '13 hours 20 minutes');

  -- P5 前受金: fresh advance from an individual, nothing allocated yet.
  p5 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 5, 500000, 'bank_transfer',
    'サトウ ケンイチ', NULL,
    '新規案件の前受金。受注確定待ちのため未充当のまま保留。',
    v_producer, (CURRENT_DATE - 5)::TIMESTAMPTZ + INTERVAL '9 hours 18 minutes');

  -- P6 反対充当: allocated to the wrong order, reversed by the manager with a
  -- reason, then re-allocated to the correct order. Ledger keeps all three rows.
  x := (LEAST(o_amt[6], o_amt[7]) / 2 / 1000) * 1000;
  p6 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 12, x, 'bank_transfer',
    'ヤマトホールディングス株式会社 東京本社経理部',
    'FB-' || to_char(CURRENT_DATE - 12, 'YYYYMMDD') || '-0777',
    '振込名義が注文情報と不一致。営業経由で確認済（担当: 佐藤）。',
    v_producer, (CURRENT_DATE - 12)::TIMESTAMPTZ + INTERVAL '15 hours 2 minutes');
  a_wrong := pg_temp.seed_alloc(v_tenant, p6, o_id[7], x, CURRENT_DATE - 10, NULL, NULL,
    v_producer, (CURRENT_DATE - 10)::TIMESTAMPTZ + INTERVAL '11 hours 40 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p6, o_id[7], -x, CURRENT_DATE - 8, a_wrong,
    '充当先受注の誤り（正: ' || o_no[6] || '）。営業からの申告により取消。',
    v_manager, (CURRENT_DATE - 8)::TIMESTAMPTZ + INTERVAL '9 hours 27 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p6, o_id[6], x, CURRENT_DATE - 8, NULL, NULL,
    v_producer, (CURRENT_DATE - 8)::TIMESTAMPTZ + INTERVAL '9 hours 33 minutes');

  -- P7 一部充当: 60% received, half the order allocated, remainder open.
  part7_amt := (o_amt[8] * 6 / 10 / 1000) * 1000;
  part7_alloc := (o_amt[8] * 5 / 10 / 1000) * 1000;
  p7 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 9, part7_amt, 'bank_transfer',
    'GLOBAL TRADING PTE. LTD.',
    'FB-' || to_char(CURRENT_DATE - 9, 'YYYYMMDD') || '-0912',
    '海外送金。着金額と請求額の差異を確認中のため一部のみ充当。',
    v_producer, (CURRENT_DATE - 9)::TIMESTAMPTZ + INTERVAL '16 hours 44 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p7, o_id[8], part7_alloc, CURRENT_DATE - 8, NULL, NULL,
    v_producer, (CURRENT_DATE - 8)::TIMESTAMPTZ + INTERVAL '10 hours 12 minutes');

  -- P8 現金入金: tiny cash top-up for the bank-fee shortfall on the same order.
  p8 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 3, 3300, 'cash',
    '現金持込（営業部 田中）', NULL,
    '振込手数料差引分の現金補填。',
    v_producer, (CURRENT_DATE - 3)::TIMESTAMPTZ + INTERVAL '17 hours 5 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p8, o_id[8], 3300, CURRENT_DATE - 3, NULL, NULL,
    v_producer, (CURRENT_DATE - 3)::TIMESTAMPTZ + INTERVAL '17 hours 9 minutes');

  -- P9 滞留前受金: aged advance sitting unallocated for 70 days.
  p9 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 70, 800000, 'bank_transfer',
    'カ）フジサワブツサン', 'FB-' || to_char(CURRENT_DATE - 70, 'YYYYMMDD') || '-0031',
    '大型案件の着手金。分割受注の確定後に充当予定のまま滞留。要フォロー。',
    v_producer, (CURRENT_DATE - 70)::TIMESTAMPTZ + INTERVAL '10 hours 2 minutes');

  -- P10 相殺: offset settlement recorded as method "other" against order 7.
  x := (o_amt[7] / 4 / 1000) * 1000;
  p10 := pg_temp.seed_payment(
    v_tenant, CURRENT_DATE - 2, x, 'other',
    '相殺）ミナトコウギョウ', NULL,
    '買掛金との相殺処理。振込ではないため入金方法=その他で記録。',
    v_producer, (CURRENT_DATE - 2)::TIMESTAMPTZ + INTERVAL '11 hours 21 minutes');
  PERFORM pg_temp.seed_alloc(v_tenant, p10, o_id[7], x, CURRENT_DATE - 2, NULL, NULL,
    v_producer, (CURRENT_DATE - 2)::TIMESTAMPTZ + INTERVAL '11 hours 25 minutes');

  RAISE NOTICE 'Seeded 10 payments across 8 orders for tenant %', v_tenant;
END;
$$;

DROP FUNCTION pg_temp.seed_payment(UUID, DATE, BIGINT, TEXT, TEXT, TEXT, TEXT, UUID, TIMESTAMPTZ);
DROP FUNCTION pg_temp.seed_alloc(UUID, UUID, UUID, BIGINT, DATE, UUID, TEXT, UUID, TIMESTAMPTZ);

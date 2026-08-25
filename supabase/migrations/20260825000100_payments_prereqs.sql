-- Payment management PRE-01 / PRE-02 (docs/basic-design_payment-management.md):
-- orders need a total amount before outstanding balances can be derived, and
-- tenants carry the monthly close date (DP-07). Amounts are stored in the
-- smallest currency unit (JPY: 1 yen) per DP-04.

ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS total_amount BIGINT NOT NULL DEFAULT 0
  CHECK (total_amount >= 0);

ALTER TABLE public.tenants
ADD COLUMN IF NOT EXISTS payments_closed_through DATE;

-- Backfill demo/seed orders with deterministic, plausible amounts
-- (50,000 - 1,500,000 JPY derived from the order id) so derived views have
-- data to work with. Scoped to demo tenants only: real tenants keep 0 until
-- edited via set_order_amount.
UPDATE public.orders
SET total_amount = ((abs(hashtext(id::text)) % 146) + 5) * 10000
WHERE total_amount = 0
  AND tenant_id IN (SELECT id FROM public.tenants WHERE is_demo);

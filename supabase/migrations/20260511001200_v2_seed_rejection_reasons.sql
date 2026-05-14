-- V2 Phase 1: default rejection reason templates.

INSERT INTO rejection_reasons (code, label_ja, label_en, severity, display_order) VALUES
  ('LIGHTING', '照明・露出に問題', 'Lighting/exposure issue', 'major', 10),
  ('COMPOSITION', '構図に修正必要', 'Composition needs adjustment', 'major', 20),
  ('COLOR_BALANCE', '色調整が必要', 'Color balance issue', 'minor', 30),
  ('RESOLUTION', '解像度が低い', 'Resolution too low', 'blocker', 40),
  ('BACKGROUND', '背景に違和感', 'Background issue', 'minor', 50),
  ('PRODUCT_VISIBILITY', '商品が見えにくい', 'Product visibility issue', 'major', 60),
  ('BRAND_GUIDE', 'ブランドガイド違反', 'Brand guideline violation', 'blocker', 70),
  ('OTHER', 'その他', 'Other', 'minor', 999)
ON CONFLICT (code) DO NOTHING;

DO $$
BEGIN
  PERFORM pg_notify('pgrst', 'reload schema');
END;
$$;


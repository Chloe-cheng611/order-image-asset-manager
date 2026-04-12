-- Insert sample orders
INSERT INTO orders (id, order_no, title, status, created_at, updated_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'SS24-BLZ-001', 'Spring/Summer 2024 Collection - Blue Blazer', 'active', '2024-01-15', '2024-03-20'),
  ('11111111-1111-1111-1111-111111111112', 'SS24-BLZ-001A', 'Blue Blazer Variant A', 'active', '2024-01-16', '2024-03-18'),
  ('11111111-1111-1111-1111-111111111113', 'SS24-BLZ-001B', 'Blue Blazer Variant B', 'active', '2024-01-16', '2024-03-18'),
  ('11111111-1111-1111-1111-111111111114', 'SS24-BLZ-001C', 'Blue Blazer Variant C - Slim Fit', 'active', '2024-01-17', '2024-03-19'),
  ('11111111-1111-1111-1111-111111111115', 'SS24-TRS-015', 'Matching Grey Trousers', 'active', '2024-02-01', '2024-03-15'),
  ('11111111-1111-1111-1111-111111111116', 'SS24-SHT-032', 'White Dress Shirt', 'active', '2024-02-05', '2024-03-10'),
  ('11111111-1111-1111-1111-111111111117', 'SS24-TIE-008', 'Navy Silk Tie', 'active', '2024-02-10', '2024-03-12'),
  ('11111111-1111-1111-1111-111111111118', 'SS24-PKT-004', 'Pocket Square Set', 'active', '2024-02-12', '2024-03-14'),
  ('11111111-1111-1111-1111-111111111119', 'SS24-SHO-021', 'Brown Oxford Shoes', 'active', '2024-02-15', '2024-03-16'),
  ('11111111-1111-1111-1111-111111111120', 'SS24-BLT-009', 'Leather Belt', 'active', '2024-02-18', '2024-03-17'),
  ('11111111-1111-1111-1111-111111111121', 'SS24-WTH-003', 'Dress Watch', 'active', '2024-02-20', '2024-03-18'),
  ('11111111-1111-1111-1111-111111111122', 'FW23-BLZ-045', 'Fall/Winter 2023 Navy Blazer', 'archived', '2023-09-01', '2023-11-20'),
  ('11111111-1111-1111-1111-111111111123', 'SS23-BLZ-012', 'Spring/Summer 2023 Blue Blazer', 'archived', '2023-02-15', '2023-05-10'),
  ('11111111-1111-1111-1111-111111111124', 'FW22-BLZ-089', 'Fall/Winter 2022 Classic Blazer', 'archived', '2022-08-20', '2022-12-05'),
  ('11111111-1111-1111-1111-111111111125', 'SS24-JKT-055', 'Leather Jacket Black', 'active', '2024-02-22', '2024-03-19'),
  ('11111111-1111-1111-1111-111111111126', 'SS24-DRS-078', 'Summer Dress Floral', 'active', '2024-02-25', '2024-03-20')
ON CONFLICT (order_no) DO NOTHING;

-- Insert order links for the main order (SS24-BLZ-001)
-- SAME links
INSERT INTO order_links (source_order_id, target_order_id, link_type, group_name) VALUES
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111112', 'same', 'main'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111113', 'same', 'main'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111114', 'same', 'variants')
ON CONFLICT (source_order_id, target_order_id, link_type) DO NOTHING;

-- RELATIONS links
INSERT INTO order_links (source_order_id, target_order_id, link_type, group_name) VALUES
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111115', 'relations', 'main'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111116', 'relations', 'main'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111117', 'relations', 'accessories'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111118', 'relations', 'accessories')
ON CONFLICT (source_order_id, target_order_id, link_type) DO NOTHING;

-- REFERENCES links
INSERT INTO order_links (source_order_id, target_order_id, link_type, group_name) VALUES
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111122', 'references', NULL),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111123', 'references', NULL),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111124', 'references', NULL)
ON CONFLICT (source_order_id, target_order_id, link_type) DO NOTHING;

-- Insert candidates for the main order
INSERT INTO candidates (source_order_id, target_order_id, reason, confidence, suggested_column) VALUES
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111119', 'Referenced by 3 similar orders in the same collection', 'high', 'relations'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111120', 'Frequently paired with blazers in past seasons', 'medium', 'relations'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111121', 'Suggested by style guidelines', 'low', 'references')
ON CONFLICT (source_order_id, target_order_id) DO NOTHING;

-- Insert sample audit logs
INSERT INTO audit_logs (order_id, action, entry_type, target_order_no, column_name, details, created_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'added', 'link', 'SS24-BLZ-001A', 'same', 'Added to SAME column', NOW() - INTERVAL '2 minutes'),
  ('11111111-1111-1111-1111-111111111111', 'removed', 'link', 'SS24-JKT-055', 'relations', 'Removed from RELATIONS column', NOW() - INTERVAL '15 minutes'),
  ('11111111-1111-1111-1111-111111111111', 'updated', 'tag', 'SS24-BLZ-001', NULL, 'Updated image tags', NOW() - INTERVAL '1 hour'),
  ('11111111-1111-1111-1111-111111111111', 'added', 'candidate', 'SS24-SHO-021', 'relations', 'Accepted candidate suggestion', NOW() - INTERVAL '2 hours'),
  ('11111111-1111-1111-1111-111111111111', 'added', 'link', 'SS24-TRS-015', 'relations', 'Added to RELATIONS column', NOW() - INTERVAL '1 day');

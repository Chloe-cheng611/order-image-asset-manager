-- Create orders table
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create order_links table (for same, relations, references columns)
CREATE TABLE IF NOT EXISTS order_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  target_order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  link_type TEXT NOT NULL CHECK (link_type IN ('same', 'relations', 'references')),
  group_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(source_order_id, target_order_id, link_type)
);

-- Create image_assets table
CREATE TABLE IF NOT EXISTS image_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  filename TEXT NOT NULL,
  tags TEXT[] DEFAULT '{}',
  note TEXT,
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create candidates table
CREATE TABLE IF NOT EXISTS candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  target_order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  suggested_column TEXT NOT NULL CHECK (suggested_column IN ('same', 'relations', 'references')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(source_order_id, target_order_id)
);

-- Create audit_logs table
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('added', 'removed', 'updated')),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('link', 'tag', 'candidate')),
  target_order_no TEXT NOT NULL,
  column_name TEXT CHECK (column_name IN ('same', 'relations', 'references')),
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_order_links_source ON order_links(source_order_id);
CREATE INDEX IF NOT EXISTS idx_order_links_target ON order_links(target_order_id);
CREATE INDEX IF NOT EXISTS idx_order_links_type ON order_links(link_type);
CREATE INDEX IF NOT EXISTS idx_image_assets_order ON image_assets(order_id);
CREATE INDEX IF NOT EXISTS idx_candidates_source ON candidates(source_order_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_order ON audit_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

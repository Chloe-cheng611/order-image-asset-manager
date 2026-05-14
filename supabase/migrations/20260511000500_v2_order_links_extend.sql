-- V2 Phase 1: extend order_links and normalize undirected link types.

ALTER TABLE order_links
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual'
  CHECK (source IN ('manual', 'candidate', 'system')),
ADD COLUMN IF NOT EXISTS candidate_id UUID REFERENCES candidates(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS confidence NUMERIC(4,3)
  CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
ADD COLUMN IF NOT EXISTS note TEXT,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE order_links
DROP CONSTRAINT IF EXISTS order_links_source_order_id_target_order_id_link_type_key;

WITH ranked_links AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY
        CASE WHEN link_type IN ('same', 'relations') THEN LEAST(source_order_id, target_order_id) ELSE source_order_id END,
        CASE WHEN link_type IN ('same', 'relations') THEN GREATEST(source_order_id, target_order_id) ELSE target_order_id END,
        link_type
      ORDER BY created_at ASC, id ASC
    ) AS duplicate_rank
  FROM order_links
  WHERE deleted_at IS NULL
)
UPDATE order_links ol
SET
  deleted_at = NOW(),
  metadata = COALESCE(ol.metadata, '{}'::jsonb) || jsonb_build_object('v2_duplicate_archived', TRUE)
FROM ranked_links rl
WHERE ol.id = rl.id
  AND rl.duplicate_rank > 1;

UPDATE order_links
SET
  source_order_id = target_order_id,
  target_order_id = source_order_id
WHERE link_type IN ('same', 'relations')
  AND source_order_id > target_order_id
  AND deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.normalize_order_link_pair()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  tmp UUID;
BEGIN
  IF NEW.source_order_id = NEW.target_order_id THEN
    RAISE EXCEPTION 'Self link is not allowed';
  END IF;

  IF NEW.link_type IN ('same', 'relations')
     AND NEW.source_order_id > NEW.target_order_id THEN
    tmp := NEW.source_order_id;
    NEW.source_order_id := NEW.target_order_id;
    NEW.target_order_id := tmp;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_order_link_pair ON order_links;
CREATE TRIGGER trg_normalize_order_link_pair
BEFORE INSERT OR UPDATE OF source_order_id, target_order_id, link_type
ON order_links
FOR EACH ROW EXECUTE FUNCTION public.normalize_order_link_pair();

CREATE UNIQUE INDEX IF NOT EXISTS uniq_order_links_active_pair
ON order_links(source_order_id, target_order_id, link_type)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_order_links_source_active
ON order_links(source_order_id, link_type)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_order_links_target_active
ON order_links(target_order_id, link_type)
WHERE deleted_at IS NULL;


-- V2 Phase 1: relation graph aggregation for the Relation Map screen.

CREATE OR REPLACE FUNCTION public.get_relation_graph(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
BEGIN
  WITH active_links AS (
    SELECT *
    FROM order_links
    WHERE deleted_at IS NULL
      AND (source_order_id = p_order_id OR target_order_id = p_order_id)
  ),
  pending_candidates AS (
    SELECT *
    FROM candidates
    WHERE status = 'pending'
      AND (source_order_id = p_order_id OR target_order_id = p_order_id)
  ),
  node_ids AS (
    SELECT p_order_id AS id
    UNION SELECT source_order_id FROM active_links
    UNION SELECT target_order_id FROM active_links
    UNION SELECT source_order_id FROM pending_candidates
    UNION SELECT target_order_id FROM pending_candidates
  ),
  nodes AS (
    SELECT id, order_no, title, status, review_status, asset_status
    FROM orders
    WHERE id IN (SELECT id FROM node_ids)
      AND deleted_at IS NULL
  )
  SELECT jsonb_build_object(
    'nodes', COALESCE((SELECT jsonb_agg(to_jsonb(nodes)) FROM nodes), '[]'::jsonb),
    'links', COALESCE((SELECT jsonb_agg(to_jsonb(active_links)) FROM active_links), '[]'::jsonb),
    'candidates', COALESCE((SELECT jsonb_agg(to_jsonb(pending_candidates)) FROM pending_candidates), '[]'::jsonb)
  )
  INTO result;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_relation_graph(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_relation_graph(UUID) TO authenticated;


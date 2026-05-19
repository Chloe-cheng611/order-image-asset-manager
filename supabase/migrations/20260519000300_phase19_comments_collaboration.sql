-- Phase 19: Comments and collaboration loop.
-- Adds comments table supporting order/asset/review/link entities,
-- mention tracking via structured IDs, and optional audit logging.

CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  -- Polymorphic: entity_type determines which ID field is used
  entity_type TEXT NOT NULL CHECK (entity_type IN ('order', 'asset', 'review', 'link')),
  entity_id UUID NOT NULL,
  -- Commenter (required)
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Comment text and mentions
  content TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 5000),
  mention_ids UUID[] NOT NULL DEFAULT '{}'::UUID[],
  mention_text TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  -- Rejection reason linkage (for review context)
  rejection_reason_id UUID REFERENCES public.rejection_reasons(id) ON DELETE SET NULL,
  -- Tracking
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

DROP TRIGGER IF EXISTS trg_comments_updated_at ON public.comments;
CREATE TRIGGER trg_comments_updated_at
BEFORE UPDATE ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_comments_order_created
ON public.comments(order_id, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_comments_entity
ON public.comments(entity_type, entity_id, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_comments_author_created
ON public.comments(author_id, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_comments_asset_entity
ON public.comments(entity_id, created_at DESC)
WHERE entity_type = 'asset' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_comments_review_entity
ON public.comments(entity_id, created_at DESC)
WHERE entity_type = 'review' AND deleted_at IS NULL;

-- GIN index for mention lookups
CREATE INDEX IF NOT EXISTS idx_comments_mention_ids
ON public.comments USING GIN (mention_ids)
WHERE deleted_at IS NULL;

ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

-- Select: can see comments on accessible orders
DROP POLICY IF EXISTS comments_select_own ON public.comments;
CREATE POLICY comments_select_own
ON public.comments FOR SELECT
TO authenticated
USING (public.can_access_order(order_id));

-- Insert: can comment on accessible orders
DROP POLICY IF EXISTS comments_insert_own ON public.comments;
CREATE POLICY comments_insert_own
ON public.comments FOR INSERT
TO authenticated
WITH CHECK (
  author_id = auth.uid()
  AND public.can_access_order(order_id)
  AND public.is_role_in('designer', 'reviewer', 'producer', 'manager', 'admin')
);

-- Update: can only update own comments, within 1 hour
DROP POLICY IF EXISTS comments_update_own ON public.comments;
CREATE POLICY comments_update_own
ON public.comments FOR UPDATE
TO authenticated
USING (
  author_id = auth.uid()
  AND deleted_at IS NULL
  AND public.can_access_order(order_id)
  AND (CURRENT_TIMESTAMP - created_at) < INTERVAL '1 hour'
)
WITH CHECK (
  author_id = auth.uid()
  AND deleted_at IS NULL
  AND public.can_access_order(order_id)
);

-- Soft delete: can only delete own comments, within 1 hour
DROP POLICY IF EXISTS comments_delete_own ON public.comments;
CREATE POLICY comments_delete_own
ON public.comments FOR DELETE
TO authenticated
USING (
  author_id = auth.uid()
  AND deleted_at IS NULL
  AND public.can_access_order(order_id)
  AND (CURRENT_TIMESTAMP - created_at) < INTERVAL '1 hour'
);

-- Function to create a comment with mention parsing
CREATE OR REPLACE FUNCTION public.create_comment(
  p_order_id UUID,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_content TEXT,
  p_mention_user_emails TEXT[] DEFAULT '{}'::TEXT[],
  p_rejection_reason_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  clean_content TEXT;
  mention_user_ids UUID[];
  mention_user_emails_arr TEXT[];
  inserted_comment_id UUID;
  tenant_id UUID;
  is_significant BOOLEAN;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('designer', 'reviewer', 'producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF NOT public.can_access_order(p_order_id) THEN
    RAISE EXCEPTION 'Order access denied';
  END IF;

  IF p_entity_type NOT IN ('order', 'asset', 'review', 'link') THEN
    RAISE EXCEPTION 'Invalid entity type';
  END IF;

  -- Validate content
  clean_content := NULLIF(trim(COALESCE(p_content, '')), '');
  IF clean_content IS NULL THEN
    RAISE EXCEPTION 'Content cannot be empty';
  END IF;

  IF char_length(clean_content) > 5000 THEN
    RAISE EXCEPTION 'Content exceeds 5000 characters';
  END IF;

  -- Resolve mention user IDs from emails
  SELECT COALESCE(array_agg(DISTINCT p.id), '{}'::UUID[])
  INTO mention_user_ids
  FROM (
    SELECT NULLIF(trim(lower(email)), '') AS email
    FROM unnest(COALESCE(p_mention_user_emails, '{}'::TEXT[])) AS raw(email)
  ) emails
  INNER JOIN public.profiles p ON p.email = emails.email
  WHERE p.tenant_id = public.current_tenant_id();

  SELECT COALESCE(array_agg(DISTINCT p.email), '{}'::TEXT[])
  INTO mention_user_emails_arr
  FROM (
    SELECT NULLIF(trim(lower(email)), '') AS email
    FROM unnest(COALESCE(p_mention_user_emails, '{}'::TEXT[])) AS raw(email)
  ) emails
  INNER JOIN public.profiles p ON p.email = emails.email
  WHERE p.tenant_id = public.current_tenant_id();

  -- Check if this is a "significant" comment
  is_significant := COALESCE(array_length(mention_user_ids, 1), 0) > 0
                   OR p_rejection_reason_id IS NOT NULL;

  INSERT INTO public.comments (
    order_id,
    entity_type,
    entity_id,
    author_id,
    content,
    mention_ids,
    mention_text,
    rejection_reason_id
  )
  VALUES (
    p_order_id,
    p_entity_type,
    p_entity_id,
    actor_id,
    clean_content,
    mention_user_ids,
    mention_user_emails_arr,
    p_rejection_reason_id
  )
  RETURNING id INTO inserted_comment_id;

  -- Log significant comments to audit_logs
  IF is_significant THEN
    INSERT INTO public.audit_logs (
      order_id,
      action,
      entry_type,
      target_order_no,
      details,
      actor_user_id,
      event_name,
      entity_type,
      entity_id,
      metadata,
      "after"
    )
    SELECT
      p_order_id,
      'added',
      'comment',
      o.order_no,
      'Added comment: ' || clean_content,
      actor_id,
      'comment.created',
      p_entity_type,
      p_entity_id,
      jsonb_build_object(
        'comment_id', inserted_comment_id,
        'mention_count', array_length(mention_user_ids, 1),
        'has_rejection_reason', p_rejection_reason_id IS NOT NULL
      ),
      jsonb_build_object(
        'comment_id', inserted_comment_id,
        'content_preview', substring(clean_content, 1, 100)
      )
    FROM public.orders o
    WHERE o.id = p_order_id;
  END IF;

  RETURN inserted_comment_id;
END;
$$;

-- Function to update a comment
CREATE OR REPLACE FUNCTION public.update_comment(
  p_comment_id UUID,
  p_content TEXT,
  p_mention_user_emails TEXT[] DEFAULT '{}'::TEXT[],
  p_rejection_reason_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target_comment comments%ROWTYPE;
  clean_content TEXT;
  mention_user_ids UUID[];
  mention_user_emails_arr TEXT[];
  is_significant BOOLEAN;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO target_comment
  FROM public.comments
  WHERE id = p_comment_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF target_comment IS NULL THEN
    RAISE EXCEPTION 'Comment not found';
  END IF;

  IF target_comment.author_id <> actor_id THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF (CURRENT_TIMESTAMP - target_comment.created_at) > INTERVAL '1 hour' THEN
    RAISE EXCEPTION 'Cannot update comment after 1 hour';
  END IF;

  -- Validate content
  clean_content := NULLIF(trim(COALESCE(p_content, '')), '');
  IF clean_content IS NULL THEN
    RAISE EXCEPTION 'Content cannot be empty';
  END IF;

  -- Resolve mention user IDs from emails
  SELECT COALESCE(array_agg(DISTINCT p.id), '{}'::UUID[])
  INTO mention_user_ids
  FROM (
    SELECT NULLIF(trim(lower(email)), '') AS email
    FROM unnest(COALESCE(p_mention_user_emails, '{}'::TEXT[])) AS raw(email)
  ) emails
  INNER JOIN public.profiles p ON p.email = emails.email
  WHERE p.tenant_id = public.current_tenant_id();

  SELECT COALESCE(array_agg(DISTINCT p.email), '{}'::TEXT[])
  INTO mention_user_emails_arr
  FROM (
    SELECT NULLIF(trim(lower(email)), '') AS email
    FROM unnest(COALESCE(p_mention_user_emails, '{}'::TEXT[])) AS raw(email)
  ) emails
  INNER JOIN public.profiles p ON p.email = emails.email
  WHERE p.tenant_id = public.current_tenant_id();

  UPDATE public.comments
  SET
    content = clean_content,
    mention_ids = mention_user_ids,
    mention_text = mention_user_emails_arr,
    rejection_reason_id = p_rejection_reason_id,
    updated_at = NOW()
  WHERE id = p_comment_id;

  RETURN p_comment_id;
END;
$$;

-- Function to delete a comment (soft delete)
CREATE OR REPLACE FUNCTION public.delete_comment(p_comment_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target_comment comments%ROWTYPE;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO target_comment
  FROM public.comments
  WHERE id = p_comment_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF target_comment IS NULL THEN
    RAISE EXCEPTION 'Comment not found';
  END IF;

  IF target_comment.author_id <> actor_id THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF (CURRENT_TIMESTAMP - target_comment.created_at) > INTERVAL '1 hour' THEN
    RAISE EXCEPTION 'Cannot delete comment after 1 hour';
  END IF;

  UPDATE public.comments
  SET deleted_at = NOW()
  WHERE id = p_comment_id;

  RETURN p_comment_id;
END;
$$;

-- Grant execute permissions to authenticated users
REVOKE EXECUTE ON FUNCTION public.create_comment(UUID, TEXT, UUID, TEXT, TEXT[], UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_comment(UUID, TEXT, TEXT[], UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.delete_comment(UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_comment(UUID, TEXT, UUID, TEXT, TEXT[], UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_comment(UUID, TEXT, TEXT[], UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_comment(UUID) TO authenticated;

-- Update audit_logs entry_type constraint to include 'comment'
ALTER TABLE public.audit_logs
DROP CONSTRAINT IF EXISTS audit_logs_entry_type_check;

ALTER TABLE public.audit_logs
ADD CONSTRAINT audit_logs_entry_type_check
CHECK (entry_type IN ('link', 'tag', 'candidate', 'asset', 'order', 'review', 'comment'));

NOTIFY pgrst, 'reload schema';

-- Phase 20: In-app notification system.
-- Adds notifications table with automatic trigger from comments mentions.

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('mention')),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('order', 'asset', 'review', 'link')),
  entity_id UUID NOT NULL,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  comment_id UUID NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_notifications_updated_at ON public.notifications;
CREATE TRIGGER trg_notifications_updated_at
BEFORE UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
ON public.notifications(recipient_id, is_read DESC, created_at DESC)
WHERE is_read = FALSE;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
ON public.notifications(recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_comment
ON public.notifications(comment_id);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Select: only own notifications
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
ON public.notifications FOR SELECT
TO authenticated
USING (recipient_id = auth.uid());

-- Update: only own notifications (to mark as read)
DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
ON public.notifications FOR UPDATE
TO authenticated
USING (recipient_id = auth.uid())
WITH CHECK (recipient_id = auth.uid());

-- Delete: only own notifications
DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;
CREATE POLICY notifications_delete_own
ON public.notifications FOR DELETE
TO authenticated
USING (recipient_id = auth.uid());

-- Function to mark a notification as read
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.notifications
  SET is_read = TRUE,
      read_at = NOW()
  WHERE id = p_notification_id
    AND recipient_id = actor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification not found';
  END IF;

  RETURN p_notification_id;
END;
$$;

-- Function to mark all notifications as read for current user
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  updated_count INTEGER;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.notifications
  SET is_read = TRUE,
      read_at = NOW()
  WHERE recipient_id = actor_id
    AND is_read = FALSE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;

  RETURN updated_count;
END;
$$;

-- Trigger function to create notifications when a comment mentions users
CREATE OR REPLACE FUNCTION public.create_notifications_for_mentions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mention_user_id UUID;
BEGIN
  -- If comment has mentions, create notification for each mentioned user
  IF NEW.mention_ids IS NOT NULL AND array_length(NEW.mention_ids, 1) > 0 THEN
    FOREACH mention_user_id IN ARRAY NEW.mention_ids
    LOOP
      -- Skip if the mentioned user is the comment author (don't notify yourself)
      IF mention_user_id <> NEW.author_id THEN
        INSERT INTO public.notifications (
          recipient_id,
          trigger_type,
          entity_type,
          entity_id,
          order_id,
          comment_id,
          is_read
        )
        VALUES (
          mention_user_id,
          'mention',
          NEW.entity_type,
          NEW.entity_id,
          NEW.order_id,
          NEW.id
        )
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_comments_create_notifications ON public.comments;
CREATE TRIGGER trg_comments_create_notifications
AFTER INSERT ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.create_notifications_for_mentions();

-- Grant execute permissions
REVOKE EXECUTE ON FUNCTION public.mark_notification_read(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.mark_notification_read(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

NOTIFY pgrst, 'reload schema';

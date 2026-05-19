// Generated from the remote Supabase PostgREST OpenAPI schema.
// Phase 17 keeps these types as helper references; app read/write contracts stay in lib/types.ts.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      "asset_reviews": {
        Row: {
          "id": string | null
          "asset_id": string | null
          "order_id": string | null
          "reviewer_id": string | null
          "judgment": string | null
          "reason_id": string | null
          "reason_text": string | null
          "comment_text": string | null
          "asset_snapshot": Json | null
          "created_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["asset_reviews"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["asset_reviews"]["Row"]>
        Relationships: []
      }
      "audit_logs": {
        Row: {
          "id": string | null
          "order_id": string | null
          "action": string | null
          "entry_type": string | null
          "target_order_no": string | null
          "column_name": string | null
          "details": string | null
          "created_at": string | null
          "actor_user_id": string | null
          "event_name": string | null
          "entity_type": string | null
          "entity_id": string | null
          "metadata": Json | null
          "before": Json | null
          "after": Json | null
          "actor_ip": string | null
          "actor_user_agent": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["audit_logs"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["audit_logs"]["Row"]>
        Relationships: []
      }
      "candidates": {
        Row: {
          "id": string | null
          "source_order_id": string | null
          "target_order_id": string | null
          "reason": string | null
          "confidence": string | null
          "suggested_column": string | null
          "created_at": string | null
          "status": string | null
          "resolved_by": string | null
          "resolved_at": string | null
          "model_version": string | null
          "metadata": Json | null
        }
        Insert: Partial<Database["public"]["Tables"]["candidates"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["candidates"]["Row"]>
        Relationships: []
      }
      "demo_quota_events": {
        Row: {
          "id": string | null
          "tenant_id": string | null
          "user_id": string | null
          "action": string | null
          "weight": number | null
          "metadata": Json | null
          "created_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["demo_quota_events"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["demo_quota_events"]["Row"]>
        Relationships: []
      }
      "demo_reset_runs": {
        Row: {
          "id": string | null
          "tenant_id": string | null
          "actor_user_id": string | null
          "status": string | null
          "details": Json | null
          "created_at": string | null
          "completed_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["demo_reset_runs"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["demo_reset_runs"]["Row"]>
        Relationships: []
      }
      "image_assets": {
        Row: {
          "id": string | null
          "order_id": string | null
          "storage_path": string | null
          "filename": string | null
          "tags": string[] | null
          "note": string | null
          "uploaded_at": string | null
          "asset_role": string | null
          "review_status": string | null
          "is_hero": boolean | null
          "uploaded_by": string | null
          "reviewed_by": string | null
          "reviewed_at": string | null
          "file_size_bytes": number | null
          "mime_type": string | null
          "width": number | null
          "height": number | null
          "deleted_at": string | null
          "metadata": Json | null
          "replaced_count": number | null
          "last_replaced_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["image_assets"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["image_assets"]["Row"]>
        Relationships: []
      }
      "order_links": {
        Row: {
          "id": string | null
          "source_order_id": string | null
          "target_order_id": string | null
          "link_type": string | null
          "group_name": string | null
          "created_at": string | null
          "created_by": string | null
          "source": string | null
          "candidate_id": string | null
          "confidence": number | null
          "note": string | null
          "metadata": Json | null
          "deleted_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["order_links"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["order_links"]["Row"]>
        Relationships: []
      }
      "orders": {
        Row: {
          "id": string | null
          "order_no": string | null
          "title": string | null
          "status": string | null
          "created_at": string | null
          "updated_at": string | null
          "asset_status": string | null
          "review_status": string | null
          "assignee_id": string | null
          "reviewer_id": string | null
          "priority": number | null
          "brand": string | null
          "season": string | null
          "category": string | null
          "channel": string | null
          "due_at": string | null
          "reviewed_by": string | null
          "reviewed_at": string | null
          "deleted_at": string | null
          "metadata": Json | null
          "tenant_id": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["orders"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["orders"]["Row"]>
        Relationships: []
      }
      "profiles": {
        Row: {
          "id": string | null
          "email": string | null
          "display_name": string | null
          "role": string | null
          "avatar_url": string | null
          "locale": string | null
          "is_active": boolean | null
          "created_at": string | null
          "updated_at": string | null
          "tenant_id": string | null
          "is_demo_user": boolean | null
        }
        Insert: Partial<Database["public"]["Tables"]["profiles"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["profiles"]["Row"]>
        Relationships: []
      }
      "rejection_reasons": {
        Row: {
          "id": string | null
          "code": string | null
          "label_ja": string | null
          "label_en": string | null
          "description_ja": string | null
          "description_en": string | null
          "severity": string | null
          "display_order": number | null
          "is_active": boolean | null
          "created_at": string | null
          "updated_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["rejection_reasons"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["rejection_reasons"]["Row"]>
        Relationships: []
      }
      "tenant_members": {
        Row: {
          "tenant_id": string | null
          "user_id": string | null
          "role": string | null
          "is_active": boolean | null
          "created_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["tenant_members"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["tenant_members"]["Row"]>
        Relationships: []
      }
      "tenants": {
        Row: {
          "id": string | null
          "slug": string | null
          "name": string | null
          "mode": string | null
          "is_demo": boolean | null
          "demo_limits": Json | null
          "metadata": Json | null
          "created_at": string | null
          "updated_at": string | null
        }
        Insert: Partial<Database["public"]["Tables"]["tenants"]["Row"]>
        Update: Partial<Database["public"]["Tables"]["tenants"]["Row"]>
        Relationships: []
      }
    }
    Views: {
      "v_audit_logs_enriched": {
        Row: {
          "id": string | null
          "order_id": string | null
          "action": string | null
          "entry_type": string | null
          "target_order_no": string | null
          "column_name": string | null
          "details": string | null
          "created_at": string | null
          "actor_user_id": string | null
          "event_name": string | null
          "entity_type": string | null
          "entity_id": string | null
          "metadata": Json | null
          "before": Json | null
          "after": Json | null
          "actor_ip": string | null
          "actor_user_agent": string | null
          "actor_name": string | null
          "actor_avatar_url": string | null
          "actor_role": string | null
          "order_no": string | null
          "order_title": string | null
        }
        Relationships: []
      }
      "v_image_assets_with_latest_review": {
        Row: {
          "id": string | null
          "order_id": string | null
          "storage_path": string | null
          "filename": string | null
          "tags": string[] | null
          "note": string | null
          "uploaded_at": string | null
          "asset_role": string | null
          "review_status": string | null
          "is_hero": boolean | null
          "uploaded_by": string | null
          "reviewed_by": string | null
          "reviewed_at": string | null
          "file_size_bytes": number | null
          "mime_type": string | null
          "width": number | null
          "height": number | null
          "deleted_at": string | null
          "metadata": Json | null
          "replaced_count": number | null
          "last_replaced_at": string | null
          "latest_review": Json | null
        }
        Relationships: []
      }
      "v_orders_with_summary": {
        Row: {
          "id": string | null
          "order_no": string | null
          "title": string | null
          "status": string | null
          "created_at": string | null
          "updated_at": string | null
          "asset_status": string | null
          "review_status": string | null
          "assignee_id": string | null
          "reviewer_id": string | null
          "priority": number | null
          "brand": string | null
          "season": string | null
          "category": string | null
          "channel": string | null
          "due_at": string | null
          "reviewed_by": string | null
          "reviewed_at": string | null
          "deleted_at": string | null
          "metadata": Json | null
          "total_assets": number | null
          "pending_assets": number | null
          "approved_assets": number | null
          "needs_update_assets": number | null
          "rejected_assets": number | null
          "has_hero_image": boolean | null
          "total_links": number | null
          "pending_candidates": number | null
          "latest_activity_at": string | null
          "tenant_id": string | null
          "assignee_email": string | null
          "assignee_display_name": string | null
          "assignee_role": string | null
          "assignee_avatar_url": string | null
          "reviewer_email": string | null
          "reviewer_display_name": string | null
          "reviewer_role": string | null
          "reviewer_avatar_url": string | null
        }
        Relationships: []
      }
    }
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

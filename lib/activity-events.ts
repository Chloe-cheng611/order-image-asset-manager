import type { AuditLogEntry } from "@/lib/types"

/**
 * Maps an audit-log entry to a stable, localizable event key.
 * Shared by the Activity Log screen and the Workbench recent-activity panel
 * so the same event renders with the same copy everywhere.
 */
export function getActivityEventKey(entry: AuditLogEntry): string {
  const evt = (entry.eventName ?? "").toLowerCase()
  if (entry.type === "review") {
    if (evt.includes("approv")) return "review_approved"
    if (evt.includes("reject")) return "review_rejected"
    return "review_updated"
  }
  if (entry.type === "asset" && entry.action === "added") return "asset_added"
  if (entry.type === "asset") return "asset_updated"
  if (entry.type === "tag") return "tag_updated"
  if (entry.type === "link" && entry.action === "removed") return "link_removed"
  if (entry.type === "link") return "link_added"
  if (entry.type === "candidate") return "candidate_resolved"
  if (entry.type === "comment") return "comment_created"
  if (entry.type === "order") return "order_updated"
  return "default"
}

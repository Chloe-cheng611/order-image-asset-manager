export interface Link {
  id: string
  orderNo: string
  title: string
  group?: string
  imageAssetId?: string // Link to image asset for display mode
}

export interface Candidate {
  id: string
  orderNo: string
  title: string
  reason: string
  confidence: "high" | "medium" | "low"
  suggestedColumn: "same" | "relations" | "references"
}

export interface ImageAsset {
  id: string
  url: string
  filename: string
  tags: string[]
  note: string
  uploadDate: string
}

export interface Order {
  id: string
  orderNo: string
  title: string
  status: string
  createdDate: string
  updatedDate: string
}

export interface AuditLogEntry {
  id: string
  action: "added" | "removed" | "updated"
  type: "link" | "tag" | "candidate"
  targetOrderNo: string
  column?: "same" | "relations" | "references"
  timestamp: string
  details?: string
}

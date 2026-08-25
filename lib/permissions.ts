import type { ProfileRole } from "./types"

export const REVIEW_ROLES: ProfileRole[] = ["reviewer", "manager", "admin"]
export const CANDIDATE_ROLES: ProfileRole[] = ["producer", "manager", "admin"]
export const MANAGE_ROLES: ProfileRole[] = ["manager", "admin"]
// Payment segregation of duties (design doc DP-06): producer registers and
// allocates, manager reverses and closes periods.
export const PAYMENT_OPERATOR_ROLES: ProfileRole[] = ["producer", "manager", "admin"]
export const PAYMENT_APPROVER_ROLES: ProfileRole[] = ["manager", "admin"]

export const ROLE_LABELS: Record<ProfileRole, string> = {
  designer: "デザイナー",
  reviewer: "レビュアー",
  producer: "プロデューサー",
  manager: "マネージャー",
  admin: "管理者",
}

export function canReview(role?: ProfileRole | null): boolean {
  return REVIEW_ROLES.includes(role as ProfileRole)
}

export function canResolveCandidate(role?: ProfileRole | null): boolean {
  return CANDIDATE_ROLES.includes(role as ProfileRole)
}

export function canManage(role?: ProfileRole | null): boolean {
  return MANAGE_ROLES.includes(role as ProfileRole)
}

export function canOperatePayments(role?: ProfileRole | null): boolean {
  return PAYMENT_OPERATOR_ROLES.includes(role as ProfileRole)
}

export function canApprovePayments(role?: ProfileRole | null): boolean {
  return PAYMENT_APPROVER_ROLES.includes(role as ProfileRole)
}

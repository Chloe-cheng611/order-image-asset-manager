import { redirect } from "next/navigation"

import { ReviewQueueClient } from "@/components/workspace/review-queue-client"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { getCurrentUser, getCurrentProfile } from "@/lib/auth"
import { getReviewQueueDataResult } from "@/lib/actions"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"

interface Props {
  params: Promise<{ orderNo: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function getParam(sp: Record<string, string | string[] | undefined>, key: string) {
  const v = sp[key]
  return Array.isArray(v) ? v[0] : v
}

export default async function ReviewQueuePage({ params, searchParams }: Props) {
  const user = await getCurrentUser()
  const locale = await getRequestLocale()
  const messages = getMessages(locale)

  if (!user) {
    redirect("/auth")
  }

  const { orderNo } = await params
  const sp = await searchParams
  const query = getParam(sp, "q") ?? ""
  const status = getParam(sp, "status") ?? "all"
  const assetRole = getParam(sp, "assetRole") ?? "all"
  const page = Number(getParam(sp, "page") ?? 1)
  const [result, profile] = await Promise.all([
    getReviewQueueDataResult(orderNo, {
      query,
      status: status as "all" | "pending" | "approved" | "rejected" | "needs_update",
      assetRole: assetRole as "all" | "hero" | "detail" | "lifestyle" | "reference",
      page,
      pageSize: 20,
    }),
    getCurrentProfile(),
  ])
  const data = result.data

  if (!data) {
    redirect("/orders")
  }

  return (
    <WorkspaceShell
      active="review"
      currentOrderNo={data.order.orderNo}
      description={messages.workspace.review.description}
      title={messages.workspace.review.title}
      userEmail={user.email ?? null}
    >
      <ReviewQueueClient data={data} userRole={profile?.role ?? "designer"} />
    </WorkspaceShell>
  )
}

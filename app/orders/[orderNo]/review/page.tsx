import { redirect } from "next/navigation"

import { ReviewQueueClient } from "@/components/workspace/review-queue-client"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { getCurrentUser, getCurrentProfile } from "@/lib/auth"
import { getReviewQueueData } from "@/lib/actions"

interface Props {
  params: Promise<{ orderNo: string }>
}

export default async function ReviewQueuePage({ params }: Props) {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  const { orderNo } = await params
  const [data, profile] = await Promise.all([
    getReviewQueueData(orderNo),
    getCurrentProfile(),
  ])

  if (!data) {
    redirect("/orders")
  }

  return (
    <WorkspaceShell
      active="review"
      currentOrderNo={data.order.orderNo}
      description="レビュー待ちアセットを確認し、理由テンプレートつきで承認・差戻し・却下・保留を記録します。"
      title="Review Queue"
      userEmail={user.email ?? null}
    >
      <ReviewQueueClient data={data} userRole={profile?.role ?? "designer"} />
    </WorkspaceShell>
  )
}

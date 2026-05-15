import { redirect } from "next/navigation"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { ActivityLogClient } from "@/components/workspace/activity-log-client"
import { getCurrentUser } from "@/lib/auth"
import { getActivityLogData } from "@/lib/actions"

interface Props {
  params: Promise<{ orderNo: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function getParam(sp: Record<string, string | string[] | undefined>, key: string) {
  const v = sp[key]
  return Array.isArray(v) ? v[0] : v
}

export default async function ActivityLogPage({ params, searchParams }: Props) {
  const user = await getCurrentUser()
  if (!user) redirect("/auth")

  const { orderNo } = await params
  const sp = await searchParams
  const query = getParam(sp, "q") ?? ""
  const page = Number(getParam(sp, "page") ?? 1)

  const data = await getActivityLogData(orderNo, { query, page, pageSize: 50 })
  if (!data) redirect("/orders")

  return (
    <WorkspaceShell
      active="activity"
      currentOrderNo={data.order.orderNo}
      description="すべての操作・変更・レビュー・コミュニケーションの履歴を時系列で確認できる画面です。"
      title="アクティビティログ"
      userEmail={user.email ?? null}
    >
      <ActivityLogClient data={data} initialQuery={query} orderNo={orderNo} />
    </WorkspaceShell>
  )
}

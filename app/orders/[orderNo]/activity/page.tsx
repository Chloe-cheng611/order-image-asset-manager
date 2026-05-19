import { redirect } from "next/navigation"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { ActivityLogClient } from "@/components/workspace/activity-log-client"
import { getCurrentUser } from "@/lib/auth"
import { getActivityLogDataResult } from "@/lib/actions"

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
  const entryType = getParam(sp, "entryType") ?? "all"
  const eventName = getParam(sp, "eventName") ?? ""
  const actorName = getParam(sp, "actorName") ?? ""
  const dateFrom = getParam(sp, "dateFrom") ?? ""
  const dateTo = getParam(sp, "dateTo") ?? ""
  const page = Number(getParam(sp, "page") ?? 1)

  const result = await getActivityLogDataResult(orderNo, {
    query,
    entryType: entryType as "all" | "link" | "tag" | "candidate" | "asset" | "order" | "review",
    eventName,
    actorName,
    dateFrom,
    dateTo,
    page,
    pageSize: 50,
  })
  const data = result.data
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

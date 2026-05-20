import { redirect } from "next/navigation"

import { RelationMapClient } from "@/components/workspace/relation-map-client"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { getCurrentUser, getCurrentProfile } from "@/lib/auth"
import { getRelationMapData, getAllOrders } from "@/lib/actions"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"

interface Props {
  params: Promise<{ orderNo: string }>
}

export default async function RelationMapPage({ params }: Props) {
  const user = await getCurrentUser()
  const locale = await getRequestLocale()
  const messages = getMessages(locale)

  if (!user) {
    redirect("/auth")
  }

  const { orderNo } = await params
  const [data, profile, allOrders] = await Promise.all([
    getRelationMapData(orderNo),
    getCurrentProfile(),
    getAllOrders(),
  ])

  if (!data) {
    redirect("/orders")
  }

  return (
    <WorkspaceShell
      active="relations"
      currentOrderNo={data.center.orderNo}
      description={messages.workspace.relationMap.description}
      title={messages.workspace.relationMap.title}
      userEmail={user.email ?? null}
    >
      <RelationMapClient data={data} userRole={profile?.role ?? "designer"} availableOrders={allOrders} />
    </WorkspaceShell>
  )
}

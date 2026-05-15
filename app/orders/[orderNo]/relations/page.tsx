import { redirect } from "next/navigation"

import { RelationMapClient } from "@/components/workspace/relation-map-client"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { getCurrentUser, getCurrentProfile } from "@/lib/auth"
import { getRelationMapData } from "@/lib/actions"

interface Props {
  params: Promise<{ orderNo: string }>
}

export default async function RelationMapPage({ params }: Props) {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  const { orderNo } = await params
  const [data, profile] = await Promise.all([
    getRelationMapData(orderNo),
    getCurrentProfile(),
  ])

  if (!data) {
    redirect("/orders")
  }

  return (
    <WorkspaceShell
      active="relations"
      currentOrderNo={data.center.orderNo}
      description="同一、関連、参照、候補リンクをひとつの関係ビューで確認します。"
      title="Relation Map"
      userEmail={user.email ?? null}
    >
      <RelationMapClient data={data} userRole={profile?.role ?? "designer"} />
    </WorkspaceShell>
  )
}

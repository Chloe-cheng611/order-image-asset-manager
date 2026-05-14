import { redirect } from "next/navigation"

import { AssetStudioClient } from "@/components/workspace/asset-studio-client"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { getCurrentUser } from "@/lib/auth"
import { getAssetStudioData } from "@/lib/actions"

interface Props {
  params: Promise<{ orderNo: string }>
}

export default async function AssetStudioPage({ params }: Props) {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  const { orderNo } = await params
  const data = await getAssetStudioData(orderNo)

  if (!data) {
    redirect("/orders")
  }

  return (
    <WorkspaceShell
      active="studio"
      currentOrderNo={data.order.orderNo}
      description="画像アセットのアップロード、メタデータ編集、メイン画像設定をこの画面で行います。"
      title="Asset Studio"
      userEmail={user.email ?? null}
    >
      <AssetStudioClient data={data} />
    </WorkspaceShell>
  )
}

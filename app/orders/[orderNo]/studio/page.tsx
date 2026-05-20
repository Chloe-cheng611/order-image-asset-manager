import { redirect } from "next/navigation"

import { AssetStudioClient } from "@/components/workspace/asset-studio-client"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { getCurrentUser } from "@/lib/auth"
import { getAssetStudioData } from "@/lib/actions"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"

interface Props {
  params: Promise<{ orderNo: string }>
}

export default async function AssetStudioPage({ params }: Props) {
  const user = await getCurrentUser()
  const locale = await getRequestLocale()
  const messages = getMessages(locale)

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
      description={messages.workspace.studio.description}
      title={messages.workspace.studio.title}
      userEmail={user.email ?? null}
    >
      <AssetStudioClient data={data} />
    </WorkspaceShell>
  )
}

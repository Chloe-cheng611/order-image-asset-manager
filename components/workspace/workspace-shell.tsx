import type { ReactNode } from "react"

import { WorkspaceRail, type WorkspaceNavKey } from "@/components/workspace/workspace-rail"
import { WorkspaceTopbar } from "@/components/workspace/workspace-topbar"
import { getCurrentProfile } from "@/lib/auth"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"

interface WorkspaceShellProps {
  active: WorkspaceNavKey
  title: string
  description?: string
  currentOrderNo?: string | null
  userEmail?: string | null
  children: ReactNode
}

export async function WorkspaceShell({
  active,
  title,
  description,
  currentOrderNo,
  userEmail,
  children,
}: WorkspaceShellProps) {
  const [profile, locale] = await Promise.all([getCurrentProfile(), getRequestLocale()])
  const messages = getMessages(locale)
  const banner = messages.workspace.demoBanner
  const showDemoBanner = Boolean(profile?.isDemoTenant || profile?.isDemoUser)

  return (
    <main className="ops-dashboard min-h-screen">
      <div className="mx-auto max-w-[1680px] px-4 py-4 md:px-6 xl:px-8">
        <div className="grid gap-4 lg:grid-cols-[76px_minmax(0,1fr)]">
          <WorkspaceRail active={active} currentOrderNo={currentOrderNo} />
          <div className="min-w-0 space-y-4">
            <WorkspaceTopbar
              active={active}
              currentOrderNo={currentOrderNo}
              description={description}
              title={title}
              userEmail={userEmail}
            />
            {showDemoBanner ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{banner.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-amber-800">{banner.description}</p>
                  </div>
                  {profile?.tenantMode === "read_only" ? (
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-amber-700">
                      {banner.readOnly}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
            {children}
          </div>
        </div>
      </div>
    </main>
  )
}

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
      <div className="mx-auto max-w-[1680px] px-4 py-5 md:px-6 xl:px-8">
        <div className="grid gap-5 lg:grid-cols-[68px_minmax(0,1fr)]">
          <WorkspaceRail active={active} currentOrderNo={currentOrderNo} />
          <div className="min-w-0 space-y-5">
            <WorkspaceTopbar
              active={active}
              currentOrderNo={currentOrderNo}
              description={description}
              title={title}
              userEmail={userEmail}
            />
            {showDemoBanner ? (
              <div className="rounded-xl border border-[var(--hairline)] bg-white px-4 py-3 text-sm shadow-[0_1px_2px_rgba(15,17,22,0.03)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span aria-hidden="true" className="mt-1.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
                    <div>
                      <p className="text-[13px] font-medium text-[var(--ink-1)]">{banner.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-[var(--ink-4)]">{banner.description}</p>
                    </div>
                  </div>
                  {profile?.tenantMode === "read_only" ? (
                    <span className="rounded-full border border-[var(--hairline-strong)] bg-[var(--secondary)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-3)]">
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

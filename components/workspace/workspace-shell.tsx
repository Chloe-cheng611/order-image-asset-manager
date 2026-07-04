import type { ReactNode } from "react"

import { DemoBanner } from "@/components/workspace/demo-banner"
import { WorkspaceMobileNav } from "@/components/workspace/workspace-mobile-nav"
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
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--ink-1)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        href="#main-content"
      >
        {messages.workspace.skipToContent}
      </a>
      <div className="mx-auto max-w-[1680px] px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 md:px-6 md:pt-5 lg:pb-5 xl:px-8">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[68px_minmax(0,1fr)]">
          <WorkspaceRail active={active} currentOrderNo={currentOrderNo} />
          <div className="min-w-0 space-y-5" id="main-content" tabIndex={-1}>
            <WorkspaceTopbar
              active={active}
              currentOrderNo={currentOrderNo}
              description={description}
              title={title}
              userEmail={userEmail}
            />
            {showDemoBanner ? (
              <DemoBanner
                description={banner.description}
                dismissLabel={banner.dismiss}
                readOnlyLabel={profile?.tenantMode === "read_only" ? banner.readOnly : null}
                title={banner.title}
              />
            ) : null}
            {children}
          </div>
        </div>
      </div>
      <WorkspaceMobileNav active={active} currentOrderNo={currentOrderNo} />
    </main>
  )
}

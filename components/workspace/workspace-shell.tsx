import type { ReactNode } from "react"

import { WorkspaceRail, type WorkspaceNavKey } from "@/components/workspace/workspace-rail"
import { WorkspaceTopbar } from "@/components/workspace/workspace-topbar"

interface WorkspaceShellProps {
  active: WorkspaceNavKey
  title: string
  description?: string
  currentOrderNo?: string | null
  userEmail?: string | null
  children: ReactNode
}

export function WorkspaceShell({
  active,
  title,
  description,
  currentOrderNo,
  userEmail,
  children,
}: WorkspaceShellProps) {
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
            {children}
          </div>
        </div>
      </div>
    </main>
  )
}

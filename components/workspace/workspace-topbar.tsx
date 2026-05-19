import Link from "next/link"
import { ChevronRight, Package } from "lucide-react"

import { LanguageSwitcher } from "@/components/language-switcher"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { NotificationBell } from "@/components/workspace/notification-bell"
import type { WorkspaceNavKey } from "@/components/workspace/workspace-rail"

const sectionLabels: Record<WorkspaceNavKey, string> = {
  orders: "Order List",
  workbench: "Order Workbench",
  studio: "Asset Studio",
  review: "Review Queue",
  relations: "Relation Map",
  activity: "Activity Log",
}

interface WorkspaceTopbarProps {
  active: WorkspaceNavKey
  title: string
  description?: string
  currentOrderNo?: string | null
  userEmail?: string | null
}

export function WorkspaceTopbar({
  active,
  title,
  description,
  currentOrderNo,
  userEmail,
}: WorkspaceTopbarProps) {
  return (
    <header className="rounded-xl border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-2.5">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12px] text-zinc-500">
          <Link className="ops-focus-ring rounded-md px-1.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50" href="/orders">
            Orders
          </Link>
          {currentOrderNo ? (
            <>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-300" />
              <Link
                className="ops-focus-ring inline-flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 font-mono text-[11px] text-zinc-600 hover:bg-zinc-50"
                href={`/orders/${currentOrderNo}`}
              >
                <Package className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{currentOrderNo}</span>
              </Link>
            </>
          ) : null}
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-300" />
          <span className="truncate rounded-md px-1.5 py-1 font-medium text-indigo-700">{sectionLabels[active]}</span>
        </nav>

        <div className="flex items-center gap-2">
          <NotificationBell />
          <LanguageSwitcher className="hidden sm:flex" />
          <SignOutButton
            buttonClassName="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-zinc-50 px-3 text-[12.5px] text-zinc-600 shadow-none hover:bg-zinc-100"
            email={userEmail ?? null}
            showEmail={false}
            variant="outline"
          />
        </div>
      </div>

      <div className="px-4 py-4">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-500">{description}</p> : null}
      </div>
    </header>
  )
}

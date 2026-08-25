"use client"

import Link from "next/link"
import { Banknote, ClipboardList, GalleryVerticalEnd, GitBranch, LayoutDashboard, ListChecks, PackageSearch } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { cn } from "@/lib/utils"

export type WorkspaceNavKey = "orders" | "payments" | "workbench" | "studio" | "review" | "relations" | "activity"

interface WorkspaceRailProps {
  active: WorkspaceNavKey
  currentOrderNo?: string | null
}

export function WorkspaceRail({ active, currentOrderNo }: WorkspaceRailProps) {
  const { messages } = useLocale()
  const rail = messages.workspace.rail
  const orderBase = currentOrderNo ? `/orders/${currentOrderNo}` : null
  const items: Array<{
    key: WorkspaceNavKey
    label: string
    href: string | null
    icon: typeof LayoutDashboard
  }> = [
    { key: "orders", label: rail.orders, href: "/orders", icon: ListChecks },
    { key: "payments", label: rail.payments, href: orderBase ? `${orderBase}/payments` : "/payments", icon: Banknote },
    { key: "workbench", label: rail.workbench, href: orderBase, icon: LayoutDashboard },
    { key: "studio", label: rail.studio, href: orderBase ? `${orderBase}/studio` : null, icon: GalleryVerticalEnd },
    { key: "review", label: rail.review, href: orderBase ? `${orderBase}/review` : null, icon: PackageSearch },
    { key: "relations", label: rail.relations, href: orderBase ? `${orderBase}/relations` : null, icon: GitBranch },
    { key: "activity", label: rail.activity, href: orderBase ? `${orderBase}/activity` : null, icon: ClipboardList },
  ]

  return (
    <aside aria-label={rail.orders} className="hidden lg:block">
      <div className="ops-nav sticky top-4 flex h-[calc(100vh-2rem)] flex-col items-center justify-between px-2.5 py-4">
        <div className="flex flex-col items-center gap-5">
          <Link
            aria-label={rail.orders}
            className="ops-focus-ring relative flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--ink-1)] text-[11px] font-semibold tracking-[0.18em] text-white transition hover:opacity-90"
            href="/orders"
          >
            OA
          </Link>
          <span aria-hidden="true" className="h-px w-7 bg-[var(--hairline)]" />
          <nav aria-label="Workspace" className="flex flex-col gap-1">
            {items.map(({ key, label, href, icon: Icon }) => {
              const isActive = active === key
              const className = cn(
                "ops-nav-button ops-focus-ring",
                isActive && "ops-nav-button-active",
                !href && "pointer-events-none opacity-30",
              )

              return href ? (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  aria-label={label}
                  className={className}
                  href={href}
                  key={key}
                  title={label}
                >
                  <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  aria-label={label}
                  className={className}
                  key={key}
                  role="link"
                  title={label}
                >
                  <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </span>
              )
            })}
          </nav>
        </div>
      </div>
    </aside>
  )
}

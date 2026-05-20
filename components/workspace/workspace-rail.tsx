"use client"

import Link from "next/link"
import { ClipboardList, GalleryVerticalEnd, GitBranch, LayoutDashboard, ListChecks, PackageSearch } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { cn } from "@/lib/utils"

export type WorkspaceNavKey = "orders" | "workbench" | "studio" | "review" | "relations" | "activity"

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
    { key: "workbench", label: rail.workbench, href: orderBase, icon: LayoutDashboard },
    { key: "studio", label: rail.studio, href: orderBase ? `${orderBase}/studio` : null, icon: GalleryVerticalEnd },
    { key: "review", label: rail.review, href: orderBase ? `${orderBase}/review` : null, icon: PackageSearch },
    { key: "relations", label: rail.relations, href: orderBase ? `${orderBase}/relations` : null, icon: GitBranch },
    { key: "activity", label: rail.activity, href: orderBase ? `${orderBase}/activity` : null, icon: ClipboardList },
  ]

  return (
    <aside className="hidden lg:block">
      <div className="ops-nav sticky top-4 flex h-[calc(100vh-2rem)] flex-col items-center justify-between px-3 py-4">
        <div className="flex flex-col items-center gap-4">
          <Link
            aria-label={rail.orders}
            className="ops-focus-ring flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-sm font-semibold tracking-[0.2em] text-white"
            href="/orders"
          >
            OA
          </Link>
          <nav className="flex flex-col gap-2">
            {items.map(({ key, label, href, icon: Icon }) => {
              const isActive = active === key
              const className = cn(
                "ops-nav-button ops-focus-ring",
                isActive && "ops-nav-button-active",
                !href && "pointer-events-none opacity-35",
              )

              return href ? (
                <Link key={key} className={className} href={href} title={label}>
                  <Icon className="h-5 w-5" />
                </Link>
              ) : (
                <span key={key} className={className} title={label}>
                  <Icon className="h-5 w-5" />
                </span>
              )
            })}
          </nav>
        </div>
      </div>
    </aside>
  )
}

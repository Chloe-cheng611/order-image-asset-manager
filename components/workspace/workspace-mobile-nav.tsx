"use client"

import Link from "next/link"
import {
  Banknote,
  ClipboardList,
  GalleryVerticalEnd,
  GitBranch,
  LayoutDashboard,
  ListChecks,
  MoreHorizontal,
  PackageSearch,
} from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useLocale } from "@/components/providers/locale-provider"
import type { WorkspaceNavKey } from "@/components/workspace/workspace-rail"
import { cn } from "@/lib/utils"

interface WorkspaceMobileNavProps {
  active: WorkspaceNavKey
  currentOrderNo?: string | null
}

export function WorkspaceMobileNav({ active, currentOrderNo }: WorkspaceMobileNavProps) {
  const { messages } = useLocale()
  const nav = messages.workspace.mobileNav
  const rail = messages.workspace.rail
  const orderBase = currentOrderNo ? `/orders/${currentOrderNo}` : null

  const primaryItems: Array<{
    key: WorkspaceNavKey
    label: string
    href: string | null
    icon: typeof LayoutDashboard
  }> = [
    { key: "orders", label: nav.orders, href: "/orders", icon: ListChecks },
    { key: "workbench", label: nav.workbench, href: orderBase, icon: LayoutDashboard },
    { key: "studio", label: nav.studio, href: orderBase ? `${orderBase}/studio` : null, icon: GalleryVerticalEnd },
    { key: "review", label: nav.review, href: orderBase ? `${orderBase}/review` : null, icon: PackageSearch },
  ]

  const moreItems: Array<{
    key: WorkspaceNavKey
    label: string
    href: string | null
    icon: typeof GitBranch
  }> = [
    { key: "payments", label: rail.payments, href: "/payments", icon: Banknote },
    { key: "relations", label: rail.relations, href: orderBase ? `${orderBase}/relations` : null, icon: GitBranch },
    { key: "activity", label: rail.activity, href: orderBase ? `${orderBase}/activity` : null, icon: ClipboardList },
  ]

  const isMoreActive = moreItems.some(({ key }) => key === active)

  const itemClass = (isActive: boolean, disabled: boolean) =>
    cn(
      "ops-focus-ring flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-medium leading-none transition",
      isActive ? "text-[var(--accent-strong)]" : "text-[var(--ink-4)]",
      disabled && "pointer-events-none opacity-35",
    )

  return (
    <nav
      aria-label={nav.label}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--hairline)] bg-white/95 backdrop-blur-sm lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex max-w-xl items-stretch gap-0.5 px-2 py-1">
        {primaryItems.map(({ key, label, href, icon: Icon }) => {
          const isActive = active === key

          return href ? (
            <Link
              aria-current={isActive ? "page" : undefined}
              className={itemClass(isActive, false)}
              href={href}
              key={key}
            >
              <span
                className={cn(
                  "flex h-7 w-12 items-center justify-center rounded-full transition",
                  isActive && "bg-[var(--accent-soft)]",
                )}
              >
                <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={isActive ? 2 : 1.75} />
              </span>
              <span className="max-w-full truncate">{label}</span>
            </Link>
          ) : (
            <span aria-disabled="true" className={itemClass(false, true)} key={key} title={nav.requiresOrder}>
              <span className="flex h-7 w-12 items-center justify-center rounded-full">
                <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </span>
              <span className="max-w-full truncate">{label}</span>
            </span>
          )
        })}

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={nav.more}
            className={itemClass(isMoreActive, false)}
            type="button"
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full transition",
                isMoreActive && "bg-[var(--accent-soft)]",
              )}
            >
              <MoreHorizontal aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={isMoreActive ? 2 : 1.75} />
            </span>
            <span className="max-w-full truncate">{nav.more}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="mb-1 w-52" side="top">
            {moreItems.map(({ key, label, href, icon: Icon }) => (
              <DropdownMenuItem
                asChild={Boolean(href)}
                className={cn("gap-2 py-2.5", active === key && "bg-[var(--accent-soft)] text-[var(--accent-strong)]")}
                disabled={!href}
                key={key}
              >
                {href ? (
                  <Link href={href}>
                    <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                    {label}
                  </Link>
                ) : (
                  <span className="flex items-center gap-2">
                    <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                    {label}
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  )
}

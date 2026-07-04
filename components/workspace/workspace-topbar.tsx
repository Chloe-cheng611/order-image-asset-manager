"use client"

import Link from "next/link"
import { ChevronRight, Package } from "lucide-react"

import { LanguageSwitcher } from "@/components/language-switcher"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { NotificationBell } from "@/components/workspace/notification-bell"
import { useLocale } from "@/components/providers/locale-provider"
import type { WorkspaceNavKey } from "@/components/workspace/workspace-rail"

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
  const { messages } = useLocale()
  const topbar = messages.workspace.topbar

  return (
    <header className="rounded-xl border border-[var(--hairline)] bg-white shadow-[0_1px_2px_rgba(15,17,22,0.03)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--soft-divider)] px-3 py-2 sm:px-5 sm:py-2.5">
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-0.5 text-[12px] text-[var(--ink-4)] sm:gap-1">
          {currentOrderNo ? (
            <>
              {/* Root crumb is desktop-only when an order is in context: on phones the
                  order number + section already tell the story, and space is scarce. */}
              <Link
                className="ops-focus-ring hidden rounded-md px-1.5 py-1 transition hover:text-[var(--ink-1)] sm:block"
                href="/orders"
              >
                {topbar.breadcrumbOrders}
              </Link>
              <ChevronRight aria-hidden="true" className="hidden h-3.5 w-3.5 shrink-0 text-[var(--ink-4)] sm:block" />
              <Link
                className="ops-focus-ring inline-flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 font-mono text-[11px] text-[var(--ink-3)] transition hover:text-[var(--ink-1)]"
                href={`/orders/${currentOrderNo}`}
              >
                <Package aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{currentOrderNo}</span>
              </Link>
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--ink-4)]" />
            </>
          ) : null}
          <span aria-current="page" className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 font-medium text-[var(--ink-1)]">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
            <span className="truncate">{topbar.sections[active]}</span>
          </span>
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <NotificationBell />
          <LanguageSwitcher />
          <SignOutButton
            buttonClassName="ops-focus-ring h-8 w-8 rounded-md border-[var(--hairline-strong)] bg-white px-0 text-[12.5px] text-[var(--ink-3)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)] sm:w-auto sm:px-3"
            email={userEmail ?? null}
            labelClassName="hidden sm:inline"
            showEmail={false}
            variant="outline"
          />
        </div>
      </div>

      <div className="px-4 pb-3.5 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
        <h1 className="ops-heading-display text-[1.45rem] leading-tight text-[var(--ink-1)] sm:text-[2rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 line-clamp-2 max-w-3xl text-[13px] leading-6 text-[var(--ink-4)] sm:mt-2 sm:line-clamp-none sm:text-[13.5px]">
            {description}
          </p>
        ) : null}
      </div>
    </header>
  )
}

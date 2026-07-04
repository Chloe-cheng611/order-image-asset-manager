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
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[var(--soft-divider)] px-4 py-2.5 sm:px-5">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[12px] text-[var(--ink-4)]">
          <Link
            className="ops-focus-ring rounded-md px-1.5 py-1 transition hover:text-[var(--ink-1)]"
            href="/orders"
          >
            {topbar.breadcrumbOrders}
          </Link>
          {currentOrderNo ? (
            <>
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--ink-4)]" />
              <Link
                className="ops-focus-ring inline-flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 font-mono text-[11px] text-[var(--ink-3)] transition hover:text-[var(--ink-1)]"
                href={`/orders/${currentOrderNo}`}
              >
                <Package aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{currentOrderNo}</span>
              </Link>
            </>
          ) : null}
          <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--ink-4)]" />
          <span aria-current="page" className="inline-flex items-center gap-1.5 truncate rounded-md px-1.5 py-1 font-medium text-[var(--ink-1)]">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            {topbar.sections[active]}
          </span>
        </nav>

        <div className="flex items-center gap-1.5">
          <NotificationBell />
          <LanguageSwitcher />
          <SignOutButton
            buttonClassName="ops-focus-ring h-8 rounded-md border-[var(--hairline-strong)] bg-white px-3 text-[12.5px] text-[var(--ink-3)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
            email={userEmail ?? null}
            showEmail={false}
            variant="outline"
          />
        </div>
      </div>

      <div className="px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4">
        <h1 className="ops-heading-display text-[1.45rem] leading-tight text-[var(--ink-1)] sm:text-[2rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-3xl text-[13px] leading-6 text-[var(--ink-4)] sm:mt-2 sm:text-[13.5px]">{description}</p>
        ) : null}
      </div>
    </header>
  )
}

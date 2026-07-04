"use client"

import { useEffect } from "react"
import Link from "next/link"
import { AlertTriangle, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useLocale } from "@/components/providers/locale-provider"

interface WorkspaceErrorStateProps {
  error: Error & { digest?: string }
  reset: () => void
}

export function WorkspaceErrorState({ error, reset }: WorkspaceErrorStateProps) {
  const { messages } = useLocale()
  const t = messages.workspace.errorState

  useEffect(() => {
    // Surface the error for observability without breaking the boundary.
    console.error(error)
  }, [error])

  return (
    <main className="ops-dashboard flex min-h-screen items-center justify-center px-4 py-16">
      <div className="ops-panel w-full max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50">
          <AlertTriangle aria-hidden="true" className="h-6 w-6 text-amber-500" strokeWidth={2} />
        </div>
        <h1 className="ops-heading-display mt-4 text-xl text-[var(--ink-1)]">{t.title}</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--ink-4)]">{t.description}</p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <Button
            className="ops-focus-ring h-10 gap-1.5 rounded-lg bg-[var(--ink-1)] px-4 text-sm text-white shadow-none hover:bg-black"
            onClick={() => reset()}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            {t.retry}
          </Button>
          <Button
            asChild
            className="ops-focus-ring h-10 rounded-lg border-[var(--hairline-strong)] bg-white px-4 text-sm text-[var(--ink-3)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
            variant="outline"
          >
            <Link href="/orders">{t.backToOrders}</Link>
          </Button>
        </div>
      </div>
    </main>
  )
}

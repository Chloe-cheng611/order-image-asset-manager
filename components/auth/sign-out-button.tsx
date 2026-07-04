"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, LogOut } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { createClient } from "@/lib/supabase/client"
import { TruncatedTooltip } from "@/components/truncated-tooltip"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface SignOutButtonProps {
  email: string | null
  className?: string
  buttonClassName?: string
  /** Applied to the text label — lets callers hide it responsively while keeping the accessible name. */
  labelClassName?: string
  showEmail?: boolean
  variant?: "default" | "outline" | "secondary" | "ghost" | "link" | "destructive"
}

export function SignOutButton({
  email,
  className,
  buttonClassName,
  labelClassName,
  showEmail = true,
  variant = "outline",
}: SignOutButtonProps) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const { messages } = useLocale()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const handleSignOut = () => {
    setErrorMessage(null)

    startTransition(async () => {
      const { error } = await supabase.auth.signOut()

      if (error) {
        setErrorMessage(error.message)
        return
      }

      router.replace("/auth")
      router.refresh()
    })
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {showEmail && email ? (
        <TruncatedTooltip className="hidden max-w-[14rem] text-sm text-muted-foreground md:inline-flex" text={email} />
      ) : null}
      <Button
        aria-label={messages.common.signOut}
        className={cn("ops-focus-ring", buttonClassName)}
        disabled={isPending}
        onClick={handleSignOut}
        size="sm"
        title={messages.common.signOut}
        variant={variant}
      >
        {isPending ? <Loader2 className="animate-spin" /> : <LogOut />}
        <span className={labelClassName}>{messages.common.signOut}</span>
      </Button>
      {errorMessage ? <span className="text-xs text-destructive">{errorMessage}</span> : null}
    </div>
  )
}

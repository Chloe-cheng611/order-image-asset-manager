"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, LogOut } from "lucide-react"

import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"

interface SignOutButtonProps {
  email: string | null
}

export function SignOutButton({ email }: SignOutButtonProps) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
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
    <div className="flex items-center gap-2">
      {email ? <span className="hidden text-sm text-muted-foreground md:inline">{email}</span> : null}
      <Button disabled={isPending} onClick={handleSignOut} size="sm" variant="outline">
        {isPending ? <Loader2 className="animate-spin" /> : <LogOut />}
        Sign out
      </Button>
      {errorMessage ? <span className="text-xs text-destructive">{errorMessage}</span> : null}
    </div>
  )
}

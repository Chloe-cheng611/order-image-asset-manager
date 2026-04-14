"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { Loader2 } from "lucide-react"

import { createClient } from "@/lib/supabase/client"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function AuthCallbackHandler() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const searchParams = useSearchParams()
  const [message, setMessage] = useState("Finalizing your sign-in...")

  useEffect(() => {
    let isMounted = true

    const finishSignIn = async () => {
      const errorDescription = searchParams.get("error_description")

      if (errorDescription) {
        if (isMounted) {
          setMessage(errorDescription)
        }
        return
      }

      const { data, error } = await supabase.auth.getSession()

      if (error) {
        if (isMounted) {
          setMessage(error.message)
        }
        return
      }

      if (data.session) {
        router.replace("/")
        router.refresh()
        return
      }

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session) {
          router.replace("/")
          router.refresh()
        }
      })

      setTimeout(() => {
        subscription.unsubscribe()
        if (isMounted) {
          setMessage("No session was created from that link. Request a fresh email and try again.")
        }
      }, 3000)
    }

    finishSignIn()

    return () => {
      isMounted = false
    }
  }, [router, searchParams, supabase])

  const isWorking = message === "Finalizing your sign-in..."

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Complete sign-in</CardTitle>
        <CardDescription>We are checking your Supabase session.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isWorking ? (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{message}</span>
          </div>
        ) : (
          <Alert variant="destructive">
            <AlertTitle>Could not sign you in</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        {!isWorking ? (
          <Button asChild className="w-full" variant="outline">
            <Link href="/auth">Back to sign-in</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}

"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Mail, KeyRound, Loader2 } from "lucide-react"

import { createClient } from "@/lib/supabase/client"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function AuthPanel() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const searchParams = useSearchParams()
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [infoMessage, setInfoMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const callbackError = searchParams.get("error")
  const callbackMessage = searchParams.get("message")

  const friendlyCallbackMessage =
    callbackError === "auth_callback_failed"
      ? "The sign-in link could not be verified. Request a fresh email and try again."
      : callbackMessage

  const handleSendMagicLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setInfoMessage(null)
    setErrorMessage(null)

    startTransition(async () => {
      const redirectTo = `${window.location.origin}/auth/callback`
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: redirectTo,
        },
      })

      if (error) {
        setErrorMessage(error.message)
        return
      }

      setInfoMessage("Magic link sent. Open the email on this device to finish signing in.")
    })
  }

  const handleVerifyOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setInfoMessage(null)
    setErrorMessage(null)

    startTransition(async () => {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: "email",
      })

      if (error) {
        setErrorMessage(error.message)
        return
      }

      router.replace("/")
      router.refresh()
    })
  }

  return (
    <Card className="w-full max-w-md py-0 shadow-lg">
      <CardHeader className="border-b pb-6">
        <CardTitle className="text-2xl">Sign in to continue</CardTitle>
        <CardDescription>
          Use a project team email, or configure custom SMTP in Supabase before inviting outside addresses.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 py-6">
        {friendlyCallbackMessage ? (
          <Alert>
            <AlertTitle>Authentication update</AlertTitle>
            <AlertDescription>{friendlyCallbackMessage}</AlertDescription>
          </Alert>
        ) : null}

        {infoMessage ? (
          <Alert>
            <AlertTitle>Check your inbox</AlertTitle>
            <AlertDescription>{infoMessage}</AlertDescription>
          </Alert>
        ) : null}

        {errorMessage ? (
          <Alert variant="destructive">
            <AlertTitle>Sign-in failed</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <form className="space-y-4" onSubmit={handleSendMagicLink}>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <Button className="w-full" disabled={isPending || !email} type="submit">
            {isPending ? <Loader2 className="animate-spin" /> : <Mail />}
            Send magic link
          </Button>
        </form>

        <div className="rounded-lg border border-dashed border-border p-4">
          <p className="text-sm font-medium">Prefer a one-time code?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            If your Supabase email template sends a 6-digit OTP instead of a magic link, verify it here.
          </p>
          <form className="mt-4 space-y-3" onSubmit={handleVerifyOtp}>
            <div className="space-y-2">
              <Label htmlFor="otp">One-time code</Label>
              <Input
                id="otp"
                inputMode="numeric"
                placeholder="123456"
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                minLength={6}
                maxLength={6}
              />
            </div>
            <Button className="w-full" disabled={isPending || !email || otp.length !== 6} type="submit" variant="outline">
              {isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}
              Verify code
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  )
}

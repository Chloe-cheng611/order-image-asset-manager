"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, KeyRound, Mail, ShieldCheck } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { createClient } from "@/lib/supabase/client"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function AuthPanel() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const searchParams = useSearchParams()
  const { messages } = useLocale()
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [infoMessage, setInfoMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isDemoPending, startDemoTransition] = useTransition()

  const callbackError = searchParams.get("error")
  const callbackMessage = searchParams.get("message")

  const friendlyCallbackMessage =
    callbackError === "auth_callback_failed"
      ? messages.auth.messages.authCallbackFailed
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

      setInfoMessage(messages.auth.messages.magicLinkSent)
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

  const handleDemoLogin = () => {
    setInfoMessage(null)
    setErrorMessage(null)

    startDemoTransition(async () => {
      const response = await fetch("/api/auth/demo", { method: "POST" })
      const result = (await response.json()) as { success?: boolean; error?: string; redirectTo?: string }

      if (!response.ok || !result.success) {
        setErrorMessage(result.error ?? messages.auth.panel.demoLoginFailed)
        return
      }

      router.replace(result.redirectTo ?? "/orders")
      router.refresh()
    })
  }

  return (
    <div className="relative w-full max-w-xl animate-in fade-in zoom-in-95 duration-700 ease-out">
      {/* Animated glowing backdrop */}
      <div className="absolute -inset-1 -z-10 animate-pulse rounded-[2rem] bg-gradient-to-b from-indigo-500/20 to-violet-500/20 opacity-50 blur-xl transition-all duration-1000" />

      <section className="ops-panel relative overflow-hidden rounded-[1.75rem] border border-white/40 bg-white/70 shadow-2xl backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-indigo-500/15">
        <div className="border-b border-slate-100 px-5 py-6 sm:px-6 sm:py-8 md:px-8 md:py-10">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-4 inline-flex animate-in fade-in slide-in-from-bottom-2 duration-500 items-center gap-1.5 rounded-full border border-indigo-200/50 bg-indigo-50/50 px-2.5 py-1 text-[0.65rem] font-bold tracking-widest text-indigo-600 uppercase">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500"></span>
                </span>
                {messages.auth.panel.secureLogin}
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-4xl animate-in fade-in slide-in-from-bottom-3 duration-700 delay-100 fill-mode-both">{messages.auth.panel.title}</h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-500 animate-in fade-in slide-in-from-bottom-3 duration-700 delay-150 fill-mode-both">
                {messages.auth.panel.description}
              </p>
            </div>
            <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white text-indigo-600 shadow-sm sm:flex animate-in zoom-in duration-700 delay-200 fill-mode-both">
              <ShieldCheck className="h-6 w-6" />
            </div>
          </div>
        </div>

        <div className="space-y-6 px-5 py-6 sm:px-6 sm:py-8 md:px-8 md:py-8 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-200 fill-mode-both">
          {friendlyCallbackMessage ? (
            <Alert className="rounded-2xl border-slate-200 bg-slate-50/50 backdrop-blur-sm">
              <AlertTitle>{messages.auth.panel.alerts.authUpdate}</AlertTitle>
              <AlertDescription>{friendlyCallbackMessage}</AlertDescription>
            </Alert>
          ) : null}

          {infoMessage ? (
            <Alert className="rounded-2xl border-emerald-200 bg-emerald-50/80 backdrop-blur-sm">
              <AlertTitle>{messages.auth.panel.alerts.checkInbox}</AlertTitle>
              <AlertDescription>{infoMessage}</AlertDescription>
            </Alert>
          ) : null}

          {errorMessage ? (
            <Alert className="rounded-2xl border-rose-200 bg-rose-50/80 backdrop-blur-sm" variant="destructive">
              <AlertTitle>{messages.auth.panel.alerts.signInFailed}</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-0.5 -z-10 animate-pulse rounded-2xl bg-gradient-to-br from-indigo-400/35 to-violet-400/35 opacity-60 blur-md"
            />

            <div className="relative rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-5 shadow-sm">
              <span className="absolute -top-2.5 right-4 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-indigo-600 shadow-sm">
                <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-indigo-500" />
                </span>
                {messages.auth.panel.demoBadge}
              </span>

              <div className="space-y-1 pr-20">
                <p className="text-sm font-semibold text-slate-950">{messages.auth.panel.demoTitle}</p>
                <p className="text-xs leading-relaxed text-slate-600">
                  {messages.auth.panel.demoDescription}
                </p>
              </div>

              <Button
                className="group relative mt-5 h-14 w-full overflow-hidden rounded-xl bg-indigo-600 text-white shadow-lg transition-all hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-xl hover:shadow-indigo-900/20"
                disabled={isDemoPending}
                onClick={handleDemoLogin}
                type="button"
              >
                <div className="absolute inset-0 flex h-full w-full justify-center [transform:skew(-12deg)_translateX(-150%)] group-hover:duration-1000 group-hover:[transform:skew(-12deg)_translateX(150%)]">
                  <div className="relative h-full w-8 bg-white/20" />
                </div>
                <span className="relative flex items-center gap-2">
                  {isDemoPending ? (
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white/80" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  {messages.auth.panel.demoButton}
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white/70 px-4 tracking-widest text-slate-400 backdrop-blur-md">{messages.auth.panel.or}</span>
            </div>
          </div>

          <form className="space-y-4" onSubmit={handleSendMagicLink}>
            <div className="space-y-2">
              <Label className="ops-kicker ml-1 text-[0.65rem] text-slate-400" htmlFor="email">
                {messages.auth.panel.emailLabel}
              </Label>
              <div className="group relative">
                <div className="absolute -inset-0.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 opacity-0 blur transition duration-500 group-focus-within:opacity-20" />
                <Input
                  id="email"
                  autoComplete="email"
                  className="relative h-14 rounded-xl border-slate-200 bg-white/80 px-5 shadow-sm backdrop-blur-md transition-all placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:bg-white focus-visible:ring-4 focus-visible:ring-indigo-500/10"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                  type="email"
                  value={email}
                />
              </div>
            </div>

            <Button
              className="group relative h-14 w-full overflow-hidden rounded-xl bg-indigo-600 text-white shadow-lg transition-all hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-xl hover:shadow-indigo-900/20"
              disabled={isPending || !email}
              type="submit"
            >
              <div className="absolute inset-0 flex h-full w-full justify-center [transform:skew(-12deg)_translateX(-150%)] group-hover:duration-1000 group-hover:[transform:skew(-12deg)_translateX(150%)]">
                <div className="relative h-full w-8 bg-white/20" />
              </div>
              <span className="relative flex items-center gap-2">
                {isPending ? <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white/80" /> : <Mail className="h-4 w-4" />}
                {messages.auth.panel.sendMagicLink}
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Button>
          </form>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-6 backdrop-blur-sm transition-all hover:bg-slate-50">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-950">{messages.auth.panel.fallbackTitle}</p>
              <p className="text-xs leading-relaxed text-slate-500">{messages.auth.panel.fallbackDescription}</p>
            </div>

            <form className="mt-5 space-y-4" onSubmit={handleVerifyOtp}>
              <div className="space-y-2">
                <Input
                  id="otp"
                  className="h-12 rounded-xl border-slate-200 bg-white/80 px-4 text-center tracking-[0.5em] transition-all focus-visible:border-indigo-500 focus-visible:bg-white focus-visible:ring-4 focus-visible:ring-indigo-500/10"
                  inputMode="numeric"
                  maxLength={6}
                  minLength={6}
                  onChange={(event) => setOtp(event.target.value)}
                  placeholder="------"
                  value={otp}
                />
              </div>

              <Button
                className="group h-12 w-full rounded-xl border-slate-200 bg-white text-slate-700 shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:shadow-md"
                disabled={isPending || !email || otp.length !== 6}
                type="submit"
                variant="outline"
              >
                {isPending ? (
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-slate-400" />
                ) : (
                  <KeyRound className="h-4 w-4 text-slate-400 transition-colors group-hover:text-slate-700" />
                )}
                {messages.auth.panel.verifyCode}
              </Button>
            </form>
          </div>
        </div>
      </section>
    </div>
  )
}

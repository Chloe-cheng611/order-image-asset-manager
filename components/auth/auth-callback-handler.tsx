"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { ArrowRight, ShieldCheck } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { createClient } from "@/lib/supabase/client"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export function AuthCallbackHandler() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const searchParams = useSearchParams()
  const { messages } = useLocale()
  const [message, setMessage] = useState<string>(messages.auth.messages.finalizing)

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
          setMessage(messages.auth.messages.noSession)
        }
      }, 3000)
    }

    finishSignIn()

    return () => {
      isMounted = false
    }
  }, [messages.auth.messages.noSession, router, searchParams, supabase])

  const isWorking = message === messages.auth.messages.finalizing

  return (
    <section className="ops-panel w-full max-w-lg overflow-hidden">
      <div className="border-b ops-divider px-6 py-6 md:px-7 md:py-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="ops-kicker">{messages.auth.callbackPanel.kicker}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{messages.auth.callbackPanel.title}</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">{messages.auth.callbackPanel.description}</p>
          </div>
          <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-indigo-100 bg-indigo-50 text-indigo-600 sm:flex">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>
      </div>

      <div className="space-y-5 px-6 py-6 md:px-7 md:py-7">
        {isWorking ? (
          <div className="ops-panel-muted rounded-2xl p-5">
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-indigo-500" />
              <span>{message}</span>
            </div>
            <div className="mt-4 space-y-2">
              <div className="ops-skeleton h-3 w-2/3" />
              <div className="ops-skeleton h-3 w-3/4" />
            </div>
          </div>
        ) : (
          <Alert className="rounded-2xl border-rose-200 bg-rose-50/80" variant="destructive">
            <AlertTitle>{messages.auth.callbackPanel.failedTitle}</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-5">
          <p className="ops-kicker">{messages.auth.callbackPanel.nextKicker}</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">{messages.auth.callbackPanel.nextDescription}</p>
        </div>

        {!isWorking ? (
          <Button
            asChild
            className="ops-focus-ring h-12 w-full rounded-xl border-slate-200 bg-white text-slate-700 shadow-none transition hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-md"
            variant="outline"
          >
            <Link href="/auth">
              {messages.common.backToSignIn}
              <ArrowRight className="ml-auto h-4 w-4 opacity-70" />
            </Link>
          </Button>
        ) : null}
      </div>
    </section>
  )
}

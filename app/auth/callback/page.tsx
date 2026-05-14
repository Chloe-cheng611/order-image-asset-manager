import { Suspense } from "react"
import { CheckCircle2, ShieldCheck } from "lucide-react"

import { AuthCallbackHandler } from "@/components/auth/auth-callback-handler"
import { LanguageSwitcher } from "@/components/language-switcher"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"

export default async function AuthCallbackPage() {
  const locale = await getRequestLocale()
  const messages = getMessages(locale)

  return (
    <main className="ops-dashboard min-h-screen px-4 py-6 md:px-6 lg:px-8">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-7xl gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <section className="ops-panel overflow-hidden">
          <div className="flex h-full flex-col justify-between gap-8 p-6 md:p-8 lg:p-10">
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="ops-kicker">{messages.auth.callbackPage.kicker}</p>
                  <LanguageSwitcher />
                </div>
                <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
                  {messages.auth.callbackPage.title}
                </h1>
                <p className="max-w-2xl text-base leading-7 text-slate-600">{messages.auth.callbackPage.description}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="ops-stat ops-hover-card p-4">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <p className="ops-kicker">{messages.auth.callbackPage.steps[0].kicker}</p>
                  <p className="mt-2 text-sm font-semibold text-slate-950">{messages.auth.callbackPage.steps[0].title}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{messages.auth.callbackPage.steps[0].description}</p>
                </div>
                <div className="ops-stat ops-hover-card p-4">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <p className="ops-kicker">{messages.auth.callbackPage.steps[1].kicker}</p>
                  <p className="mt-2 text-sm font-semibold text-slate-950">{messages.auth.callbackPage.steps[1].title}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{messages.auth.callbackPage.steps[1].description}</p>
                </div>
              </div>
            </div>

            <div className="ops-panel-muted rounded-3xl px-5 py-4 text-sm text-slate-600">
              {messages.auth.callbackPage.tip}
            </div>
          </div>
        </section>

        <section className="flex items-center justify-center">
          <Suspense fallback={null}>
            <AuthCallbackHandler />
          </Suspense>
        </section>
      </div>
    </main>
  )
}

import { Suspense } from "react"
import { redirect } from "next/navigation"
import { ImageIcon, Link2, ShieldCheck, Sparkles, Layers } from "lucide-react"

import { AuthPanel } from "@/components/auth/auth-panel"
import { LanguageSwitcher } from "@/components/language-switcher"
import { getCurrentUser } from "@/lib/auth"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"

export default async function AuthPage() {
  const user = await getCurrentUser()
  const locale = await getRequestLocale()
  const messages = getMessages(locale)

  if (user) {
    redirect("/")
  }

  return (
    <main className="ops-dashboard relative min-h-screen px-4 py-6 md:px-6 lg:px-8">
      <div className="absolute right-6 top-6 z-50 lg:right-8 lg:top-8">
        <LanguageSwitcher />
      </div>

      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-7xl gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="relative flex flex-col justify-center lg:border-r border-slate-200/50 pr-4 lg:pr-12">
          <div className="w-full max-w-xl mx-auto lg:mx-0 py-12 lg:py-0">
            <div className="space-y-6">
              <div className="flex items-center gap-2.5 text-slate-500">
                <Layers className="h-5 w-5 text-slate-400" strokeWidth={1.5} />
                <span className="text-sm font-medium tracking-wide">
                  {messages.auth.page.kicker}
                </span>
              </div>

              <h1 className="text-balance text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
                {messages.auth.page.title}
              </h1>
              <p className="text-base leading-relaxed text-slate-500">
                {messages.auth.page.description}
              </p>
            </div>

            <div className="mt-16 space-y-8">
              {/* Feature 1 */}
              <div className="group flex gap-5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/60 bg-slate-50 text-slate-600 transition-colors group-hover:bg-white group-hover:shadow-sm">
                  <Link2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{messages.auth.page.cards.mapping.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{messages.auth.page.cards.mapping.description}</p>
                </div>
              </div>

              {/* Feature 2 */}
              <div className="group flex gap-5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/60 bg-slate-50 text-slate-600 transition-colors group-hover:bg-white group-hover:shadow-sm">
                  <ImageIcon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{messages.auth.page.cards.review.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{messages.auth.page.cards.review.description}</p>
                </div>
              </div>

              {/* Feature 3 */}
              <div className="group flex gap-5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/60 bg-slate-50 text-slate-600 transition-colors group-hover:bg-white group-hover:shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{messages.auth.page.cards.suggestions.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{messages.auth.page.cards.suggestions.description}</p>
                </div>
              </div>
            </div>

            <div className="mt-16 border-t border-slate-100 pt-8">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <p className="text-xs leading-relaxed text-slate-500">
                  <span className="font-semibold text-slate-700">{messages.auth.page.spotlightTitle}</span> — {messages.auth.page.spotlightDescription}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="flex items-center justify-center">
          <Suspense fallback={null}>
            <AuthPanel />
          </Suspense>
        </section>
      </div>
    </main>
  )
}

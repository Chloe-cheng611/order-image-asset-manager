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
    <main className="ops-dashboard relative min-h-screen px-4 pb-6 pt-28 md:px-6 lg:px-8 xl:pt-6">
      <div className="absolute right-4 top-4 z-50 sm:right-6 sm:top-6 lg:right-8 lg:top-8">
        <LanguageSwitcher />
      </div>

      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-7xl gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Marketing copy — second on mobile so the demo CTA is reachable without scrolling */}
        <section className="relative order-2 flex flex-col justify-center border-slate-200/50 pr-0 sm:pr-4 lg:border-r lg:pr-12 xl:order-none">
          <div className="w-full max-w-xl mx-auto lg:mx-0 py-8 lg:py-0">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2.5 text-slate-500">
                <div className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-slate-400" strokeWidth={1.5} aria-hidden="true" />
                  <span className="text-sm font-medium tracking-wide">
                    {messages.auth.page.kicker}
                  </span>
                </div>
                <span
                  aria-label={messages.auth.page.livePill}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700"
                >
                  <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  </span>
                  {messages.auth.page.livePill}
                </span>
              </div>

              <h1 className="text-balance text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
                {messages.auth.page.title}
              </h1>
              <p className="text-base leading-relaxed text-slate-500">
                {messages.auth.page.description}
              </p>

              <dl className="grid gap-3 sm:grid-cols-3" aria-label={messages.auth.page.kicker}>
                {messages.auth.page.stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="ops-card-lift rounded-xl border border-[var(--hairline)] bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(15,17,22,0.03)]"
                  >
                    <dt className="ops-kicker text-[var(--accent-strong)]">{stat.label}</dt>
                    <dd className="mt-1 text-[11.5px] leading-snug text-[var(--ink-4)]">{stat.description}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="mt-10 space-y-8 lg:mt-16">
              {/* Feature 1 */}
              <div className="group flex gap-5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--hairline)] bg-white text-[var(--ink-3)] transition-colors group-hover:border-[var(--ink-5)] group-hover:text-[var(--ink-1)]">
                  <Link2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{messages.auth.page.cards.mapping.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{messages.auth.page.cards.mapping.description}</p>
                </div>
              </div>

              {/* Feature 2 */}
              <div className="group flex gap-5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--hairline)] bg-white text-[var(--ink-3)] transition-colors group-hover:border-[var(--ink-5)] group-hover:text-[var(--ink-1)]">
                  <ImageIcon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{messages.auth.page.cards.review.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{messages.auth.page.cards.review.description}</p>
                </div>
              </div>

              {/* Feature 3 */}
              <div className="group flex gap-5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--hairline)] bg-white text-[var(--ink-3)] transition-colors group-hover:border-[var(--ink-5)] group-hover:text-[var(--ink-1)]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{messages.auth.page.cards.suggestions.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{messages.auth.page.cards.suggestions.description}</p>
                </div>
              </div>
            </div>

            <div className="mt-10 border-t border-slate-100 pt-8 lg:mt-16">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <p className="text-xs leading-relaxed text-slate-500">
                  <span className="font-semibold text-slate-700">{messages.auth.page.spotlightTitle}</span> — {messages.auth.page.spotlightDescription}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="order-1 flex items-center justify-center xl:order-none">
          <Suspense fallback={null}>
            <AuthPanel />
          </Suspense>
        </section>
      </div>
    </main>
  )
}

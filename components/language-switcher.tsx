"use client"

import { Languages } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { cn } from "@/lib/utils"
import type { Locale } from "@/lib/i18n"

interface LanguageSwitcherProps {
  className?: string
}

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { locale, messages, setLocale } = useLocale()

  const options: Locale[] = ["en", "ja"]

  return (
    <div className={cn("ops-panel-muted flex items-center gap-2 rounded-xl px-3 py-2", className)}>
      <div className="flex items-center gap-2 text-slate-500">
        <Languages className="h-4 w-4" />
        <span className="text-xs font-semibold uppercase tracking-[0.14em]">{messages.languageSwitcher.label}</span>
      </div>
      <div className="ml-auto flex items-center rounded-lg border border-slate-200 bg-white p-1">
        {options.map((option) => {
          const isActive = option === locale
          return (
            <button
              key={option}
              className={cn(
                "ops-focus-ring rounded-md px-3 py-1.5 text-xs font-semibold transition",
                isActive ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50",
              )}
              onClick={() => setLocale(option)}
              type="button"
            >
              {messages.languageSwitcher[option]}
            </button>
          )
        })}
      </div>
    </div>
  )
}

"use client"

import { Globe } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { cn } from "@/lib/utils"
import type { Locale } from "@/lib/i18n"

interface LanguageSwitcherProps {
  className?: string
}

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { locale, setLocale, messages } = useLocale()

  const options: { value: Locale; label: string; fullLabel: string }[] = [
    { value: "en", label: "EN", fullLabel: messages.languageSwitcher.en },
    { value: "ja", label: "JP", fullLabel: messages.languageSwitcher.ja },
  ]

  return (
    <div
      aria-label={messages.languageSwitcher.label}
      className={cn("flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5", className)}
      role="group"
    >
      <Globe aria-hidden="true" className="ml-2 h-3.5 w-3.5 text-zinc-400" />
      {options.map((option) => {
        const isActive = option.value === locale
        return (
          <button
            aria-label={option.fullLabel}
            aria-pressed={isActive}
            className={cn(
              "ops-focus-ring rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
              isActive
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-700",
            )}
            key={option.value}
            onClick={() => setLocale(option.value)}
            type="button"
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

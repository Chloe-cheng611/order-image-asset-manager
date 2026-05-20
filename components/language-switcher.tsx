"use client"

import { Globe } from "lucide-react"

import { useLocale } from "@/components/providers/locale-provider"
import { cn } from "@/lib/utils"
import type { Locale } from "@/lib/i18n"

interface LanguageSwitcherProps {
  className?: string
}

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { locale, setLocale } = useLocale()

  const options: { value: Locale; label: string }[] = [
    { value: "en", label: "EN" },
    { value: "ja", label: "JP" },
  ]

  return (
    <div className={cn("flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5", className)}>
      <Globe className="ml-2 h-3.5 w-3.5 text-zinc-400" />
      {options.map((option) => {
        const isActive = option.value === locale
        return (
          <button
            key={option.value}
            className={cn(
              "ops-focus-ring rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
              isActive
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-700",
            )}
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

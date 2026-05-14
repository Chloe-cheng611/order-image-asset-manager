"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Keyboard, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useLocale } from "@/components/providers/locale-provider"

export function KeyboardShortcutsHint() {
  const [show, setShow] = useState(true)
  const { messages } = useLocale()

  // Hide after 10 seconds
  useEffect(() => {
    const timer = setTimeout(() => setShow(false), 10000)
    return () => clearTimeout(timer)
  }, [])

  // Show again on '?' key press
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.key === "?") {
        e.preventDefault()
        setShow(true)
      }
    }

    window.addEventListener("keydown", handleKeyPress)
    return () => window.removeEventListener("keydown", handleKeyPress)
  }, [])

  if (!show) {
    return (
      <button
        onClick={() => setShow(true)}
        className="ops-focus-ring fixed bottom-5 right-5 z-50 rounded-2xl border border-slate-200 bg-white p-3 text-slate-700 shadow-[0_12px_28px_rgba(15,23,42,0.12)] transition-colors hover:bg-slate-50"
        title={messages.dashboard.keyboard.showButtonTitle}
        type="button"
      >
        <Keyboard className="h-4 w-4" />
      </button>
    )
  }

  return (
    <Card className="ops-panel fixed bottom-5 right-5 z-50 w-80 py-0">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-primary" />
            <div>
              <p className="ops-kicker">{messages.dashboard.keyboard.kicker}</p>
              <h3 className="text-sm font-semibold text-slate-950">{messages.dashboard.keyboard.title}</h3>
            </div>
          </div>
          <Button variant="ghost" size="icon" className="ops-focus-ring h-6 w-6" onClick={() => setShow(false)}>
            <X className="h-3 w-3" />
          </Button>
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">{messages.dashboard.keyboard.focusSearch}</span>
            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50 font-mono text-slate-600">
              /
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">{messages.dashboard.keyboard.toggleDisplayMode}</span>
            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50 font-mono text-slate-600">
              D
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">{messages.dashboard.keyboard.clearSelection}</span>
            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50 font-mono text-slate-600">
              Esc
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">{messages.dashboard.keyboard.showShortcutPanel}</span>
            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50 font-mono text-slate-600">
              ?
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

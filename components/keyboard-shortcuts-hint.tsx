"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Keyboard, X } from "lucide-react"
import { Button } from "@/components/ui/button"

export function KeyboardShortcutsHint() {
  const [show, setShow] = useState(true)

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
        className="fixed bottom-4 right-4 p-2 rounded-full bg-muted border border-border hover:bg-accent transition-colors z-50"
        title="Show keyboard shortcuts"
      >
        <Keyboard className="h-4 w-4" />
      </button>
    )
  }

  return (
    <Card className="fixed bottom-4 right-4 w-80 shadow-lg z-50 border-primary/20">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4" />
            <h3 className="font-semibold text-sm">Keyboard Shortcuts</h3>
          </div>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShow(false)}>
            <X className="h-3 w-3" />
          </Button>
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Focus search</span>
            <Badge variant="outline" className="font-mono">
              /
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Add link dialog</span>
            <Badge variant="outline" className="font-mono">
              A
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Toggle display mode</span>
            <Badge variant="outline" className="font-mono">
              D
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Export menu</span>
            <Badge variant="outline" className="font-mono">
              E
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Show shortcuts</span>
            <Badge variant="outline" className="font-mono">
              ?
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

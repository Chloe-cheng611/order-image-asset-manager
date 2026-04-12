"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Clock, Plus, Trash2, Edit } from "lucide-react"
import { cn } from "@/lib/utils"
import type { AuditLogEntry } from "@/lib/types"

interface AuditLogPanelProps {
  entries: AuditLogEntry[]
}

export function AuditLogPanel({ entries }: AuditLogPanelProps) {
  const getActionIcon = (action: string) => {
    switch (action) {
      case "added":
        return <Plus className="h-3 w-3" />
      case "removed":
        return <Trash2 className="h-3 w-3" />
      case "updated":
        return <Edit className="h-3 w-3" />
      default:
        return <Clock className="h-3 w-3" />
    }
  }

  const getActionColor = (action: string) => {
    switch (action) {
      case "added":
        return "text-green-500"
      case "removed":
        return "text-red-500"
      case "updated":
        return "text-blue-500"
      default:
        return "text-muted-foreground"
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Clock className="h-4 w-4" />
          Activity Log
        </CardTitle>
        <CardDescription className="text-xs">Recent changes and actions</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {entries.length === 0 ? (
            <div className="text-center py-6 text-sm text-muted-foreground">
              <Clock className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="font-medium">No activity yet</p>
              <p className="text-xs mt-1">Actions will appear here</p>
            </div>
          ) : (
            entries.map((entry) => (
              <div key={entry.id} className="flex gap-3 text-sm border-l-2 border-border pl-3 py-1">
                <div className={cn("mt-0.5", getActionColor(entry.action))}>{getActionIcon(entry.action)}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="text-xs font-mono">
                      {entry.targetOrderNo}
                    </Badge>
                    <span className="text-xs text-muted-foreground capitalize">{entry.action}</span>
                    {entry.column && (
                      <Badge variant="secondary" className="text-xs uppercase">
                        {entry.column}
                      </Badge>
                    )}
                  </div>
                  {entry.details && <p className="text-xs text-muted-foreground mt-1">{entry.details}</p>}
                  <p className="text-xs text-muted-foreground/60 mt-1">{entry.timestamp}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  )
}

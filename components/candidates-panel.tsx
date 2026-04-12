"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Check, Sparkles } from "lucide-react"
import type { Candidate } from "@/lib/types"

interface CandidatesPanelProps {
  candidates: Candidate[]
  onAcceptCandidate: (candidate: Candidate) => void
}

export function CandidatesPanel({ candidates, onAcceptCandidate }: CandidatesPanelProps) {
  const getConfidenceBadge = (confidence: string) => {
    const variants = {
      high: "bg-green-500/10 text-green-700 dark:text-green-400",
      medium: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400",
      low: "bg-gray-500/10 text-gray-700 dark:text-gray-400",
    }
    return variants[confidence as keyof typeof variants] || variants.low
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">Suggested Candidates</CardTitle>
        </div>
        <CardDescription className="text-xs">Links suggested based on reverse references</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {candidates.length === 0 ? (
          <div className="text-center py-6 text-sm text-muted-foreground">No candidates found</div>
        ) : (
          candidates.map((candidate) => (
            <div
              key={candidate.id}
              className="p-3 rounded-lg border border-border bg-card hover:bg-accent/30 transition-colors space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-foreground">{candidate.orderNo}</div>
                  <div className="text-xs text-muted-foreground truncate">{candidate.title}</div>
                </div>
                <Badge variant="secondary" className={`text-xs ${getConfidenceBadge(candidate.confidence)}`}>
                  {candidate.confidence}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground italic">"{candidate.reason}"</p>
              <Button size="sm" className="w-full gap-2 h-7 text-xs" onClick={() => onAcceptCandidate(candidate)}>
                <Check className="h-3 w-3" />
                Accept
              </Button>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}

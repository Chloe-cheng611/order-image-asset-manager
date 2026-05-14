"use client"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

interface TruncatedTooltipProps {
  text: string | null | undefined
  as?: "div" | "h1" | "h2" | "p" | "span"
  className?: string
  tooltipClassName?: string
}

export function TruncatedTooltip({
  text,
  as: Component = "span",
  className,
  tooltipClassName,
}: TruncatedTooltipProps) {
  if (!text) {
    return null
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Component className={cn("block truncate", className)}>{text}</Component>
      </TooltipTrigger>
      <TooltipContent className={cn("max-w-xs rounded-lg bg-slate-950 px-3 py-2 text-slate-50", tooltipClassName)} sideOffset={8}>
        {text}
      </TooltipContent>
    </Tooltip>
  )
}

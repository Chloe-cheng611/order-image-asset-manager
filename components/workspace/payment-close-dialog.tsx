"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { LockKeyhole } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { closePaymentsThrough } from "@/lib/payment-actions"
import { todayInTokyo } from "@/lib/utils"

interface PaymentCloseDialogProps {
  closedThrough: string | null
}

// Business dates are JST calendar dates (DP-09): "yesterday" is derived from
// the JST calendar date, not from the browser/UTC clock.
function yesterday(): string {
  const date = new Date(`${todayInTokyo()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

export function PaymentCloseDialog({ closedThrough }: PaymentCloseDialogProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const router = useRouter()
  const copy = messages.payments.close

  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [through, setThrough] = useState(yesterday())

  const canSubmit =
    !submitting
    && Boolean(through)
    && through < todayInTokyo()
    && (!closedThrough || through > closedThrough)

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)

    const result = await closePaymentsThrough(through)

    setSubmitting(false)

    if (!result.success) {
      toast({ title: result.error, variant: "destructive" })
      return
    }

    toast({ title: copy.success(result.data.closedThrough) })
    setOpen(false)
    router.refresh()
  }

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button className="gap-1.5" size="sm" variant="outline">
          <LockKeyhole aria-hidden="true" className="h-4 w-4" />
          {copy.button}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-md bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--ink-2)]">
            {copy.currentLabel}: <span className="font-semibold">{closedThrough ?? copy.notClosed}</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="close-through">{copy.dateLabel}</Label>
            <Input
              id="close-through"
              max={yesterday()}
              min={closedThrough ?? undefined}
              onChange={(event) => setThrough(event.target.value)}
              type="date"
              value={through}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => setOpen(false)} type="button" variant="outline">
            {messages.common.cancel}
          </Button>
          <Button disabled={!canSubmit} onClick={handleSubmit} type="button">
            {copy.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Ban } from "lucide-react"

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
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { voidPayment } from "@/lib/payment-actions"
import { formatMoney } from "@/lib/utils"

interface PaymentVoidDialogProps {
  paymentId: string
  paymentNo: string
  amount: number
  currency: string
  netAllocated: number
}

export function PaymentVoidDialog({ paymentId, paymentNo, amount, currency, netAllocated }: PaymentVoidDialogProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const router = useRouter()
  const copy = messages.payments.detail.void

  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [reason, setReason] = useState("")

  // Voiding requires zero net allocations (VOID_HAS_ALLOCATIONS); surface the
  // precondition instead of a disabled button with no explanation.
  const blocked = netAllocated !== 0

  if (blocked) {
    return (
      <span className="text-xs text-[var(--ink-4)]" title={copy.blockedHint}>
        {copy.blockedHint}
      </span>
    )
  }

  const handleSubmit = async () => {
    if (submitting || !reason.trim()) return
    setSubmitting(true)

    const result = await voidPayment(paymentId, reason)

    setSubmitting(false)

    if (!result.success) {
      toast({ title: result.error, variant: "destructive" })
      return
    }

    toast({ title: copy.success(result.data.paymentNo || paymentNo) })
    setOpen(false)
    setReason("")
    router.refresh()
  }

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button className="gap-1.5" size="sm" variant="outline">
          <Ban aria-hidden="true" className="h-4 w-4" />
          {copy.button}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-md bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--ink-2)]">
            {paymentNo} · <span className="font-semibold tabular-nums">{formatMoney(amount, currency)}</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="void-reason">{copy.reasonLabel}</Label>
            <Textarea
              id="void-reason"
              onChange={(event) => setReason(event.target.value)}
              placeholder={copy.reasonPlaceholder}
              rows={3}
              value={reason}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => setOpen(false)} type="button" variant="outline">
            {messages.common.cancel}
          </Button>
          <Button
            disabled={submitting || !reason.trim()}
            onClick={handleSubmit}
            type="button"
            variant="destructive"
          >
            {copy.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

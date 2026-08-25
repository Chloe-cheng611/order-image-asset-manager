"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Undo2 } from "lucide-react"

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
import { reverseAllocation } from "@/lib/payment-actions"
import { formatMoney } from "@/lib/utils"

interface PaymentReverseDialogProps {
  allocationId: string
  orderNo: string
  remaining: number
  currency: string
  isOwn: boolean
  isAdmin: boolean
}

export function PaymentReverseDialog({
  allocationId,
  orderNo,
  remaining,
  currency,
  isOwn,
  isAdmin,
}: PaymentReverseDialogProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const router = useRouter()
  const copy = messages.payments.reverse

  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [reason, setReason] = useState("")

  // DP-06: the creator cannot reverse their own allocation. Admin may, but the
  // action is flagged in the audit log — surface both facts in the UI.
  const blockedSelf = isOwn && !isAdmin

  if (blockedSelf) {
    return (
      <span className="text-xs text-[var(--ink-4)]" title={copy.selfHint}>
        {copy.selfHint}
      </span>
    )
  }

  const handleSubmit = async () => {
    if (submitting || !reason.trim()) return
    setSubmitting(true)

    const result = await reverseAllocation(allocationId, reason)

    setSubmitting(false)

    if (!result.success) {
      toast({ title: result.error, variant: "destructive" })
      return
    }

    toast({ title: copy.success })
    setOpen(false)
    setReason("")
    router.refresh()
  }

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button className="h-7 gap-1 px-2 text-xs" size="sm" variant="outline">
          <Undo2 aria-hidden="true" className="h-3.5 w-3.5" />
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
            {orderNo} · <span className="font-semibold tabular-nums">{formatMoney(remaining, currency)}</span>
          </div>
          {isOwn && isAdmin ? (
            <p className="text-xs text-amber-600">{copy.adminSelfHint}</p>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="reverse-reason">{copy.reasonLabel}</Label>
            <Textarea
              id="reverse-reason"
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

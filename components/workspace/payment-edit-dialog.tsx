"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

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
import { Textarea } from "@/components/ui/textarea"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { updatePayment } from "@/lib/payment-actions"
import { todayInTokyo } from "@/lib/utils"

interface PaymentEditDialogProps {
  paymentId: string
  payerName: string
  memo: string | null
  receivedAt: string
  amount: number
  financialLocked: boolean
}

export function PaymentEditDialog({
  paymentId,
  payerName: initialPayerName,
  memo: initialMemo,
  receivedAt: initialReceivedAt,
  amount: initialAmount,
  financialLocked,
}: PaymentEditDialogProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const router = useRouter()
  const copy = messages.payments.register
  const detail = messages.payments.detail

  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [payerName, setPayerName] = useState(initialPayerName)
  const [memo, setMemo] = useState(initialMemo ?? "")
  const [receivedAt, setReceivedAt] = useState(initialReceivedAt)
  const [amount, setAmount] = useState(String(initialAmount))

  const parsedAmount = Number.parseInt(amount.replaceAll(",", "").trim(), 10)
  const canSubmit =
    !submitting
    && payerName.trim().length > 0
    && (financialLocked || (Boolean(receivedAt) && Number.isSafeInteger(parsedAmount) && parsedAmount > 0))

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)

    const result = await updatePayment(paymentId, {
      payerName: payerName.trim(),
      memo,
      ...(financialLocked ? {} : { receivedAt, amount: parsedAmount }),
    })

    setSubmitting(false)

    if (!result.success) {
      toast({ title: result.error, variant: "destructive" })
      return
    }

    toast({ title: messages.common.save })
    setOpen(false)
    router.refresh()
  }

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          {messages.common.edit}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{messages.common.edit}</DialogTitle>
          {financialLocked ? <DialogDescription>{detail.lockedHint}</DialogDescription> : null}
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-received-at">{copy.receivedAt}</Label>
              <Input
                disabled={financialLocked}
                id="edit-received-at"
                max={todayInTokyo()}
                onChange={(event) => setReceivedAt(event.target.value)}
                type="date"
                value={receivedAt}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-amount">{copy.amount}</Label>
              <Input
                disabled={financialLocked}
                id="edit-amount"
                inputMode="numeric"
                onChange={(event) => setAmount(event.target.value)}
                value={amount}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-payer">{copy.payerName}</Label>
            <Input id="edit-payer" onChange={(event) => setPayerName(event.target.value)} value={payerName} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-memo">{copy.memo}</Label>
            <Textarea id="edit-memo" onChange={(event) => setMemo(event.target.value)} rows={2} value={memo} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => setOpen(false)} type="button" variant="outline">
            {messages.common.cancel}
          </Button>
          <Button disabled={!canSubmit} onClick={handleSubmit} type="button">
            {messages.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

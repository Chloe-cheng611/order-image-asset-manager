"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { PencilLine } from "lucide-react"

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
import { setOrderAmount } from "@/lib/payment-actions"
import { formatMoney } from "@/lib/utils"

interface OrderAmountDialogProps {
  orderId: string
  orderNo: string
  currentAmount: number
  paid: number
}

export function OrderAmountDialog({ orderId, orderNo, currentAmount, paid }: OrderAmountDialogProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const router = useRouter()
  const copy = messages.payments.orderTab.editAmount

  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [amount, setAmount] = useState(String(currentAmount))

  const parsedAmount = Number.parseInt(amount.replaceAll(",", "").trim(), 10)
  // INV-08: the total may never drop below the net paid amount.
  const belowPaid = Number.isSafeInteger(parsedAmount) && parsedAmount < paid
  const canSubmit =
    !submitting && Number.isSafeInteger(parsedAmount) && parsedAmount >= 0 && !belowPaid && parsedAmount !== currentAmount

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)

    const result = await setOrderAmount(orderId, parsedAmount)

    setSubmitting(false)

    if (!result.success) {
      toast({ title: result.error, variant: "destructive" })
      return
    }

    toast({ title: copy.success })
    setOpen(false)
    router.refresh()
  }

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button className="gap-1.5" size="sm" variant="outline">
          <PencilLine aria-hidden="true" className="h-4 w-4" />
          {copy.button}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {copy.title} — {orderNo}
          </DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-md bg-[var(--secondary)] px-3 py-2 text-sm text-[var(--ink-2)]">
            {copy.paidLabel}: <span className="font-semibold tabular-nums">{formatMoney(paid)}</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="order-amount">{copy.amountLabel}</Label>
            <Input
              id="order-amount"
              inputMode="numeric"
              onChange={(event) => setAmount(event.target.value)}
              value={amount}
            />
            {belowPaid ? (
              <p className="text-xs text-rose-600">{messages.payments.errors.amountBelowPaid}</p>
            ) : null}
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

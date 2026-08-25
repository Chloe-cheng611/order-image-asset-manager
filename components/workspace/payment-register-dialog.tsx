"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { registerPayment } from "@/lib/payment-actions"
import type { PaymentMethod } from "@/lib/types"
import { todayInTokyo } from "@/lib/utils"

// Business dates are JST calendar dates (DP-09); toISOString() would be a day
// behind between 00:00 and 09:00 JST.
const today = todayInTokyo

export function PaymentRegisterDialog() {
  const { messages } = useLocale()
  const { toast } = useToast()
  const router = useRouter()
  const copy = messages.payments.register

  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [receivedAt, setReceivedAt] = useState(today())
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer")
  const [payerName, setPayerName] = useState("")
  const [externalRef, setExternalRef] = useState("")
  const [memo, setMemo] = useState("")

  const parsedAmount = Number.parseInt(amount.replaceAll(",", "").trim(), 10)
  const canSubmit = !submitting && Boolean(receivedAt) && payerName.trim().length > 0 && Number.isSafeInteger(parsedAmount) && parsedAmount > 0

  const resetForm = () => {
    setReceivedAt(today())
    setAmount("")
    setMethod("bank_transfer")
    setPayerName("")
    setExternalRef("")
    setMemo("")
  }

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)

    const result = await registerPayment({
      receivedAt,
      amount: parsedAmount,
      method,
      payerName: payerName.trim(),
      externalRef: externalRef.trim() || undefined,
      memo: memo.trim() || undefined,
    })

    setSubmitting(false)

    if (!result.success) {
      toast({ title: result.error, variant: "destructive" })
      return
    }

    toast({
      title: result.data.idempotent ? copy.idempotent(result.data.paymentNo) : copy.success(result.data.paymentNo),
    })
    setOpen(false)
    resetForm()
    router.refresh()
  }

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button className="gap-1.5" size="sm">
          <Plus aria-hidden="true" className="h-4 w-4" />
          {messages.payments.list.register}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="payment-received-at">{copy.receivedAt}</Label>
              <Input
                id="payment-received-at"
                max={today()}
                onChange={(event) => setReceivedAt(event.target.value)}
                type="date"
                value={receivedAt}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="payment-amount">{copy.amount}</Label>
              <Input
                id="payment-amount"
                inputMode="numeric"
                onChange={(event) => setAmount(event.target.value)}
                placeholder="120000"
                value={amount}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>{copy.method}</Label>
            <Select onValueChange={(value) => setMethod(value as PaymentMethod)} value={method}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bank_transfer">{messages.payments.list.method.bank_transfer}</SelectItem>
                <SelectItem value="cash">{messages.payments.list.method.cash}</SelectItem>
                <SelectItem value="other">{messages.payments.list.method.other}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-payer">{copy.payerName}</Label>
            <Input
              id="payment-payer"
              onChange={(event) => setPayerName(event.target.value)}
              value={payerName}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-external-ref">{copy.externalRef}</Label>
            <Input
              id="payment-external-ref"
              onChange={(event) => setExternalRef(event.target.value)}
              value={externalRef}
            />
            <p className="text-xs text-[var(--ink-4)]">{copy.externalRefHint}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-memo">{copy.memo}</Label>
            <Textarea
              id="payment-memo"
              onChange={(event) => setMemo(event.target.value)}
              rows={2}
              value={memo}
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

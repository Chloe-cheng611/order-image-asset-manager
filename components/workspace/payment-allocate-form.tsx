"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { allocatePayment } from "@/lib/payment-actions"
import type { OpenOrderRow } from "@/lib/types"
import { cn, formatMoney, todayInTokyo } from "@/lib/utils"

interface PaymentAllocateFormProps {
  paymentId: string
  unallocated: number
  currency: string
  receivedAt: string
  openOrders: OpenOrderRow[]
}

// Business dates are JST calendar dates (DP-09).
const today = todayInTokyo

export function PaymentAllocateForm({ paymentId, unallocated, currency, receivedAt, openOrders }: PaymentAllocateFormProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const router = useRouter()
  const copy = messages.payments.detail.allocate

  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [effectiveOn, setEffectiveOn] = useState(today())
  const [orderFilter, setOrderFilter] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const entries = useMemo(() => {
    return openOrders
      .map((order) => {
        const raw = (amounts[order.orderId] ?? "").replaceAll(",", "").trim()
        if (!raw) return null
        const value = Number.parseInt(raw, 10)
        if (!Number.isSafeInteger(value) || value <= 0) return null
        return { orderId: order.orderId, amount: value, outstanding: order.outstanding }
      })
      .filter((entry): entry is { orderId: string; amount: number; outstanding: number } => entry !== null)
  }, [amounts, openOrders])

  const requestedTotal = entries.reduce((sum, entry) => sum + entry.amount, 0)
  const remaining = unallocated - requestedTotal
  const hasRowError = entries.some((entry) => entry.amount > entry.outstanding)
  const canSubmit = !submitting && entries.length > 0 && remaining >= 0 && !hasRowError && Boolean(effectiveOn)

  // Rows with an amount typed in stay visible even when the filter would hide
  // them, so a filter change can never silently drop part of the submission.
  const normalizedFilter = orderFilter.trim().toLowerCase()
  const visibleOrders = normalizedFilter
    ? openOrders.filter(
        (order) =>
          Boolean((amounts[order.orderId] ?? "").trim())
          || order.orderNo.toLowerCase().includes(normalizedFilter)
          || order.title.toLowerCase().includes(normalizedFilter),
      )
    : openOrders

  if (unallocated <= 0) {
    return <p className="text-sm text-[var(--ink-4)]">{copy.fullyAllocated}</p>
  }

  if (openOrders.length === 0) {
    return <p className="text-sm text-[var(--ink-4)]">{copy.empty}</p>
  }

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)

    const result = await allocatePayment(
      paymentId,
      entries.map(({ orderId, amount }) => ({ orderId, amount })),
      effectiveOn,
    )

    setSubmitting(false)

    if (!result.success) {
      toast({ title: result.error, variant: "destructive" })
      return
    }

    toast({ title: copy.success })
    setAmounts({})
    router.refresh()
  }

  return (
    <div className="space-y-4">
      <Input
        className="h-8 max-w-xs"
        onChange={(event) => setOrderFilter(event.target.value)}
        placeholder={copy.searchPlaceholder}
        value={orderFilter}
      />
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{copy.columns.order}</TableHead>
              <TableHead className="text-right">{copy.columns.outstanding}</TableHead>
              <TableHead className="w-40 text-right">{copy.columns.amount}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleOrders.map((order) => {
              const raw = (amounts[order.orderId] ?? "").replaceAll(",", "").trim()
              const value = raw ? Number.parseInt(raw, 10) : 0
              const exceedsOutstanding = Number.isSafeInteger(value) && value > order.outstanding

              return (
                <TableRow key={order.orderId}>
                  <TableCell>
                    <div className="font-medium text-[var(--ink-2)]">{order.orderNo}</div>
                    <div className="max-w-[280px] truncate text-xs text-[var(--ink-4)]">{order.title}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-[var(--ink-3)]">
                    {formatMoney(order.outstanding, currency)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Input
                      aria-invalid={exceedsOutstanding}
                      className={cn("h-8 text-right tabular-nums", exceedsOutstanding && "border-rose-400")}
                      inputMode="numeric"
                      onChange={(event) =>
                        setAmounts((prev) => ({ ...prev, [order.orderId]: event.target.value }))
                      }
                      placeholder="0"
                      value={amounts[order.orderId] ?? ""}
                    />
                    {exceedsOutstanding ? (
                      <p className="mt-1 text-xs text-rose-600">{messages.payments.errors.orderOverpaid}</p>
                    ) : null}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-[var(--hairline)] bg-[var(--secondary)] p-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Label htmlFor="allocation-effective-on">{copy.effectiveOn}</Label>
          <Input
            className="h-8 w-40"
            id="allocation-effective-on"
            max={today()}
            min={receivedAt || undefined}
            onChange={(event) => setEffectiveOn(event.target.value)}
            type="date"
            value={effectiveOn}
          />
        </div>
        <div className="flex items-end gap-4">
          <div className="text-right">
            <div className="text-xs text-[var(--ink-4)]">{copy.remaining}</div>
            <div
              className={cn(
                "text-lg font-semibold tabular-nums",
                remaining < 0 ? "text-rose-600" : "text-[var(--ink-1)]",
              )}
            >
              {formatMoney(remaining, currency)}
            </div>
            {remaining < 0 ? <div className="text-xs text-rose-600">{copy.exceeds}</div> : null}
          </div>
          <Button disabled={!canSubmit} onClick={handleSubmit} type="button">
            {copy.submit}
          </Button>
        </div>
      </div>
    </div>
  )
}

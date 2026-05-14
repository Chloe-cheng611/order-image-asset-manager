"use client"

import { useLocale } from "@/components/providers/locale-provider"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

interface RemoveLinkDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  linkInfo: { orderNo: string; title: string } | null
}

export function RemoveLinkDialog({ open, onOpenChange, onConfirm, linkInfo }: RemoveLinkDialogProps) {
  const { messages } = useLocale()

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{messages.dashboard.removeDialog.title}</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-semibold text-foreground">
              {messages.dashboard.removeDialog.description(linkInfo?.orderNo ?? "")}
            </span>
            <br />
            <span className="text-xs text-muted-foreground">{linkInfo?.title}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{messages.common.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{messages.common.remove}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

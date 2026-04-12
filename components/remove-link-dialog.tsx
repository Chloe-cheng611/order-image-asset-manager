"use client"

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
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove Link</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to remove the link to{" "}
            <span className="font-semibold text-foreground">{linkInfo?.orderNo}</span>?
            <br />
            <span className="text-xs text-muted-foreground">{linkInfo?.title}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

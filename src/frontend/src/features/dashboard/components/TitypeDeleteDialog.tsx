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
import { useTitypeStore } from "@/features/dashboard/stores/useTitypeStore"
import { useText } from "@/locales"
import type { TitypeDto } from "@/services/titype"

// TitypeDeleteDialog confirms one removal. The dialog names the row it is about to drop, because the submenu that
// opened it already closed and nothing else on screen would say which one is going.
export function TitypeDeleteDialog({
  titype,
  open,
  onOpenChange,
}: {
  titype: TitypeDto | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const text = useText()
  const messages = text.dashboard.titype
  const remove = useTitypeStore((state) => state.remove)

  const submit = async () => {
    if (!titype) {
      return
    }
    try {
      await remove(titype.key)
      onOpenChange(false)
    } catch {
      // A failed delete keeps the dialog open so the retry targets the same row.
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{messages.delete}</AlertDialogTitle>
          <AlertDialogDescription>
            {titype ? messages.deleteDescription(titype.name) : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.common.action.cancel}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void submit()}>
            {text.common.action.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

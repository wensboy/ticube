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
import { alertService } from "@/features/alerts/libs/alert"
import { useQuestionTypeStore } from "@/features/dashboard/stores/useQuestionTypeStore"
import { useText } from "@/locales"
import type { QuestionTypeDto } from "@/services/biz/questiontype"

// QuestionTypeDeleteDialog confirms one removal. The dialog names the row it is about to drop, because the submenu that
// opened it already closed and nothing else on screen would say which one is going.
export function QuestionTypeDeleteDialog({
  questionType,
  open,
  onOpenChange,
}: {
  questionType: QuestionTypeDto | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const text = useText()
  const messages = text.dashboard.questionType
  const remove = useQuestionTypeStore((state) => state.remove)

  const submit = async () => {
    if (!questionType) {
      return
    }
    try {
      await remove(questionType.key)
      alertService.success(messages.alerts.deleteSuccess.title, messages.alerts.deleteSuccess.content)
      onOpenChange(false)
    } catch {
      // A failed delete keeps the dialog open so the retry targets the same row.
      alertService.fail(messages.alerts.deleteFailed.title, messages.alerts.deleteFailed.content)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{messages.delete}</AlertDialogTitle>
          <AlertDialogDescription>
            {questionType ? messages.deleteDescription(questionType.name) : null}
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

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { PathPicker } from '@/features/question-bank/components/PathPicker'
import { useText } from '@/locales'

// QuestionBankImportDialog adds a bank by pointing at a directory. The directory is the whole input: the manifest
// inside it is what the parser reads, so nothing here asks for a name.
export function QuestionBankImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const text = useText()
  const messages = text.questionBank
  const [path, setPath] = useState('')
  const [pin, setPin] = useState(false)

  // The dialog stays mounted while closed, so the reset belongs on the opening edge: every open starts from an
  // empty picker and an unpinned toggle, and no previous visit can leave the switch armed behind the closing
  // animation.
  useEffect(() => {
    if (open) {
      setPath('')
      setPin(false)
    }
  }, [open])

  // A stray click outside must not throw the draft away: the dialog only leaves through its own buttons.
  return (
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{messages.importTitle}</DialogTitle>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="import-path">{messages.pathLabel}</FieldLabel>
            <PathPicker id="import-path" directory value={path} onChange={setPath} />
            <FieldDescription>{messages.importPathHint}</FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="import-pin">{messages.pathPinLabel}</FieldLabel>
            </FieldContent>
            <Switch id="import-pin" checked={pin} onCheckedChange={setPin} />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {text.common.action.cancel}
          </Button>
          <Button onClick={() => onOpenChange(false)}>{text.common.action.confirm}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

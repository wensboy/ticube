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
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { FolderOpenIcon } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { alertService } from '@/features/alerts/libs/alert'
import { useImportedBankStore } from '@/features/question-bank/stores/useImportedBankStore'
import { componentService } from '@/services/component'
import { useText } from '@/locales'

// QuestionBankImportDialog adds a bank by pointing at a directory. The directory is the whole input: the manifest
// inside it is what the parser reads, so nothing here asks for a name.
//
// The directory is chosen through the backend's own chooser rather than a file input: a file input hands the page a
// stand in for the path, and the import opens the directory on the other side, so the path has to be the real one.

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
  const pending = useImportedBankStore((state) => state.pending)
  const error = useImportedBankStore((state) => state.error)
  const importBank = useImportedBankStore((state) => state.importBank)
  const clearError = useImportedBankStore((state) => state.clearError)

  // The dialog stays mounted while closed, so the reset belongs on the opening edge: every open starts from an empty
  // field, an unpinned toggle and no leftover failure.
  useEffect(() => {
    if (open) {
      setPath('')
      setPin(false)
      clearError()
    }
  }, [open, clearError])

  // Picking a directory is a backend call, because the browser never learns a real path from its own picker.
  const choose = async () => {
    const chosen = await componentService.pickDirectory()
    if (chosen) {
      setPath(chosen)
      clearError()
    }
  }

  const submit = async () => {
    if (!path.trim()) {
      alertService.warn(text.common.alerts.invalidForm.title, text.common.alerts.invalidForm.content)
      return
    }
    if (await importBank(path, pin)) {
      alertService.success(messages.alerts.importSuccess.title, messages.alerts.importSuccess.content)
      onOpenChange(false)
    } else {
      alertService.fail(messages.alerts.importFailed.title, messages.alerts.importFailed.content)
    }
  }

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
            <InputGroup>
              {/* The control sits in the addon rather than beside the field: the row is the field, and the button is
                  how the field gets its value. */}
              <InputGroupAddon align="inline-start">
                <InputGroupButton
                  size="icon-xs"
                  aria-label={messages.pathChoose}
                  onClick={() => void choose()}
                >
                  <FolderOpenIcon />
                </InputGroupButton>
              </InputGroupAddon>
              <InputGroupInput
                id="import-path"
                value={path}
                readOnly
                placeholder={messages.importPathHint}
                aria-invalid={Boolean(error)}
              />
            </InputGroup>
            <FieldDescription>{error || messages.importPathChosenHint}</FieldDescription>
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
          <Button onClick={() => void submit()} disabled={pending}>
            {text.common.action.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

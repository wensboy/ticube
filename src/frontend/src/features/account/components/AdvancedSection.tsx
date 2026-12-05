import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldContent, FieldDescription, FieldTitle } from '@/components/ui/field'
import { DeleteAccountDialog } from '@/features/account/components/DeleteAccountDialog'
import { SettingGroupCard } from '@/features/account/layouts/SettingGroupCard'
import { useText } from '@/locales'

// AdvancedSection holds the controls that reach beyond the profile itself. It opens with the one action that
// cannot be undone, kept behind its own confirmation dialog.
export function AdvancedSection() {
  const text = useText()
  const messages = text.account.advanced
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <>
      <SettingGroupCard title={messages.dangersTitle}>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldTitle>{messages.deleteLabel}</FieldTitle>
            <FieldDescription>{messages.deleteHint}</FieldDescription>
          </FieldContent>
          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            {messages.deleteAction}
          </Button>
        </Field>
      </SettingGroupCard>
      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </>
  )
}

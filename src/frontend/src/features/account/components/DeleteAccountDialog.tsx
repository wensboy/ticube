import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { alertService } from '@/features/alerts/libs/alert'
import { deleteAccountSchema, type DeleteAccountValues } from '@/features/account/models/schema'
import { useDismissSession } from '@/features/auth/hooks/useDismissSession'
import { readAuth } from '@/features/auth/libs/session'
import { useText } from '@/locales'
import { sessionService } from '@/services/session'

// DeleteAccountDialog asks for the password before the account goes. The password is the whole confirmation: the
// session service checks it against the stored hash, then stamps the account and its profile rows (or drops them
// when the document asks for a hard delete) and records the action.
//
// The dialog dismisses the session locally after the removal. The call already released the live pair, so a sign out
// would be a second action for an account that no longer exists.
export function DeleteAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const text = useText()
  const messages = text.account.advanced
  const rejected = text.account.errors.passwordRejected
  const dismiss = useDismissSession()
  const { register, handleSubmit, reset, setError, formState } = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '' },
    mode: 'onSubmit',
  })

  const submit = handleSubmit(
    async (values) => {
      const auth = readAuth()
      if (!auth) {
        setError('password', { message: rejected })
        alertService.fail(
          text.account.alerts.deleteFailed.title,
          text.account.alerts.deleteFailed.content,
        )
        return
      }
      try {
        await sessionService.unregister(auth, values.password)
      } catch {
        // A wrong password and a backend that cannot reach its tables read the same to the person retrying, so both
        // are reported on the field they typed into.
        setError('password', { message: rejected })
        alertService.fail(
          text.account.alerts.deleteFailed.title,
          text.account.alerts.deleteFailed.content,
        )
        return
      }
      alertService.success(
        text.account.alerts.deleteSuccess.title,
        text.account.alerts.deleteSuccess.content,
      )
      onOpenChange(false)
      await dismiss()
    },
    () => {
      alertService.warn(text.common.alerts.invalidForm.title, text.common.alerts.invalidForm.content)
    },
  )

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          // The password is never kept: reopening starts from an empty field.
          reset({ password: '' })
        }
        onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{messages.deleteLabel}</AlertDialogTitle>
          <AlertDialogDescription>{messages.confirmDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        <form onSubmit={submit}>
          <Field data-invalid={Boolean(formState.errors.password)}>
            <FieldLabel htmlFor="delete-password">{messages.passwordLabel}</FieldLabel>
            <Input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              placeholder={messages.passwordPlaceholder}
              aria-invalid={Boolean(formState.errors.password)}
              {...register('password')}
            />
            <FieldError errors={[formState.errors.password]} />
          </Field>
        </form>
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

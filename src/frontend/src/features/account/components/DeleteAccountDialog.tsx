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
import { deleteAccountSchema, type DeleteAccountValues } from '@/features/account/models/schema'
import { useLogout } from '@/features/auth/hooks/useLogout'
import { useText } from '@/locales'
import { deleteAccount } from '@/mocks'

// DeleteAccountDialog asks for the password before the account goes. The password is the whole confirmation: an
// account cannot be removed by a click alone.
export function DeleteAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const text = useText()
  const messages = text.account.advanced
  const logout = useLogout()
  const { register, handleSubmit, reset, setError, formState } = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '' },
    mode: 'onSubmit',
  })

  const submit = handleSubmit(async (values) => {
    let accepted = false
    try {
      accepted = deleteAccount(values.password)
    } catch {
      // A build without the endpoint cannot confirm anything, so it reports the same rejection as a wrong password
      // instead of closing on an unverified click.
      accepted = false
    }
    if (!accepted) {
      setError('password', { message: text.account.errors.passwordRejected })
      return
    }
    onOpenChange(false)
    // The account is gone, so is its session: logging out is what carries the interface back to the login page.
    await logout()
  })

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

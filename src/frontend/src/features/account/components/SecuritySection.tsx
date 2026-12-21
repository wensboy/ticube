import { zodResolver } from '@hookform/resolvers/zod'
import { EraserIcon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Toggle } from '@/components/ui/toggle'
import { alertService } from '@/features/alerts/libs/alert'
import { SettingGroupCard } from '@/features/account/layouts/SettingGroupCard'
import { securitySchema, type SecurityValues } from '@/features/account/models/schema'
import { readAuth } from '@/features/auth/libs/session'
import { useText } from '@/locales'
import { userService } from '@/services/biz/user'

// SecuritySection collects the current password and its replacement. Validation runs on blur, so the mismatch
// between the new password and its confirmation shows up as soon as the field is left, and leaving the edit mode
// is what sends the change.
//
// A rejection is reported on the current password field: the local schema already guarantees length and match, so
// the one failure the form can fix is the stored password not matching the one typed here.
export function SecuritySection() {
  const text = useText()
  const rejected = text.account.errors.passwordRejected
  const [editMode, setEditMode] = useState(false)
  const { register, formState, reset, handleSubmit, setError, clearErrors } = useForm<SecurityValues>({
    resolver: zodResolver(securitySchema),
    defaultValues: { oldPassword: '', newPassword: '', checkPassword: '' },
    mode: 'onBlur',
  })

  const submit = handleSubmit(
    async (values) => {
      clearErrors()
      const auth = readAuth()
      if (!auth) {
        setError('oldPassword', { message: rejected })
        alertService.fail(
          text.account.alerts.passwordFailed.title,
          text.account.alerts.passwordFailed.content,
        )
        return
      }
      try {
        await userService.changePassword(auth, {
          oldPassword: values.oldPassword,
          newPassword: values.newPassword,
        })
        alertService.success(
          text.account.alerts.passwordSuccess.title,
          text.account.alerts.passwordSuccess.content,
        )
        reset()
        setEditMode(false)
      } catch {
        setError('oldPassword', { message: rejected })
        alertService.fail(
          text.account.alerts.passwordFailed.title,
          text.account.alerts.passwordFailed.content,
        )
      }
    },
    () => {
      alertService.warn(text.common.alerts.invalidForm.title, text.common.alerts.invalidForm.content)
    },
  )

  return (
    <SettingGroupCard
      title={text.account.security.groupTitle}
      actions={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={text.account.clear}
          disabled={!editMode}
          onClick={() => {
            clearErrors()
            reset()
          }}
        >
          <EraserIcon />
        </Button>
      }
      toggle={
        <Toggle
          size="sm"
          pressed={editMode}
          onPressedChange={(next) => {
            if (next) {
              setEditMode(true)
              return
            }
            void submit()
          }}
          aria-label={text.account.editMode}
        >
          <PencilIcon />
        </Toggle>
      }
    >
      <div className="flex max-w-sm flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="oldPassword">{text.account.security.oldLabel}</Label>
          <Input
            id="oldPassword"
            type="password"
            autoComplete="current-password"
            placeholder={text.account.security.oldPlaceholder}
            disabled={!editMode}
            {...register('oldPassword')}
          />
          <FieldError errors={[formState.errors.oldPassword]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="newPassword">{text.account.security.newLabel}</Label>
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            placeholder={text.account.security.newPlaceholder}
            disabled={!editMode}
            {...register('newPassword')}
          />
          <FieldError errors={[formState.errors.newPassword]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="checkPassword">{text.account.security.checkLabel}</Label>
          <Input
            id="checkPassword"
            type="password"
            autoComplete="new-password"
            placeholder={text.account.security.checkPlaceholder}
            disabled={!editMode}
            {...register('checkPassword')}
          />
          <FieldError errors={[formState.errors.checkPassword]} />
        </div>
      </div>
    </SettingGroupCard>
  )
}

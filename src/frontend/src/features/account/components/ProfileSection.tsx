import { zodResolver } from '@hookform/resolvers/zod'
import { EraserIcon, PencilIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { avatarOrDefault } from '@/features/account/libs/avatar'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Toggle } from '@/components/ui/toggle'
import { alertService } from '@/features/alerts/libs/alert'
import { SettingGroupCard } from '@/features/account/layouts/SettingGroupCard'
import { profileSchema, type ProfileValues } from '@/features/account/models/schema'
import { useProfileStore } from '@/features/account/stores/profile'
import { useText } from '@/locales'

// ProfileSection pairs the identity fields on the left with the avatar on the right. The card header switches the
// section between read only and editable, and leaving the mode is what saves: the design has no separate submit, so
// the toggle is the commit.
//
// uid and account stay read only in both modes. The account is the second half of the pair the front end stored, so
// renaming it here would leave that pair pointing at no row.
export function ProfileSection() {
  const text = useText()
  const messages = text.account.profile
  const loadFailed = text.account.errors.loadFailed
  const saveFailed = text.account.errors.saveFailed
  const profile = useProfileStore((state) => state.profile)
  const load = useProfileStore((state) => state.load)
  const save = useProfileStore((state) => state.save)
  const [editMode, setEditMode] = useState(false)
  const [avatar, setAvatar] = useState('')
  const [cardError, setCardError] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)

  const { register, formState, getValues, reset, handleSubmit, clearErrors } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { uid: '', uname: '', uaccount: '' },
    mode: 'onBlur',
  })

  useEffect(() => {
    load().catch(() => setCardError(loadFailed))
  }, [load, loadFailed])

  // The rows arrive after the first render, so the form is filled once they are here. A save writes them back into
  // the store, which re-fills the same values and leaves whatever is being typed alone.
  useEffect(() => {
    if (!profile) {
      return
    }
    reset({ uid: profile.uid, uname: profile.uname, uaccount: profile.account })
    setAvatar(profile.avatar)
  }, [profile, reset])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }
    // The avatar column holds text, so the picked image is read as a data URL: the saved row then renders on its own
    // without a second file the interface would have to keep track of.
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatar(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleClear = () => {
    clearErrors()
    setCardError('')
    reset({ uid: getValues('uid'), uname: '', uaccount: getValues('uaccount') })
  }

  const submit = handleSubmit(
    async (values) => {
      setCardError('')
      try {
        await save({ uname: values.uname, avatar })
        alertService.success(
          text.account.alerts.profileSuccess.title,
          text.account.alerts.profileSuccess.content,
        )
        setEditMode(false)
      } catch {
        setCardError(saveFailed)
        alertService.fail(
          text.account.alerts.profileFailed.title,
          text.account.alerts.profileFailed.content,
        )
      }
    },
    () => {
      alertService.warn(text.common.alerts.invalidForm.title, text.common.alerts.invalidForm.content)
    },
  )

  return (
    <SettingGroupCard
      title={messages.groupTitle}
      actions={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={text.account.clear}
          disabled={!editMode}
          onClick={handleClear}
        >
          <EraserIcon />
        </Button>
      }
      toggle={
        <Toggle
          size="sm"
          pressed={editMode}
          onPressedChange={(next) => {
            setCardError('')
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
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <div className="flex flex-1 flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="uid">{messages.uidLabel}</Label>
            <Input
              id="uid"
              placeholder={messages.uidPlaceholder}
              disabled
              {...register('uid')}
            />
            <FieldError errors={[formState.errors.uid]} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="uname">{messages.nameLabel}</Label>
            <Input
              id="uname"
              placeholder={messages.namePlaceholder}
              disabled={!editMode}
              {...register('uname')}
            />
            <FieldError errors={[formState.errors.uname]} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="uaccount">{messages.accountLabel}</Label>
            <Input
              id="uaccount"
              placeholder={messages.accountPlaceholder}
              disabled
              {...register('uaccount')}
            />
            <FieldError errors={[formState.errors.uaccount]} />
          </div>
          <FieldError>{cardError}</FieldError>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2">
          <button
            type="button"
            aria-label={messages.avatarLabel}
            disabled={!editMode}
            className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={() => fileRef.current?.click()}
          >
            <Avatar className="size-28">
              <AvatarImage src={avatarOrDefault(avatar)} alt={messages.avatarLabel} />
              <AvatarFallback className="text-xl">{messages.avatarFallback}</AvatarFallback>
            </Avatar>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <p className="max-w-32 text-center text-xs text-muted-foreground">{messages.avatarHint}</p>
        </div>
      </div>
    </SettingGroupCard>
  )
}

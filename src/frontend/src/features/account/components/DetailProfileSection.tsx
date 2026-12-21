import { zodResolver } from '@hookform/resolvers/zod'
import { EraserIcon, PencilIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupText,
  InputGroupTextarea,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Toggle } from '@/components/ui/toggle'
import { alertService } from '@/features/alerts/libs/alert'
import { SettingGroupCard } from '@/features/account/layouts/SettingGroupCard'
import {
  detailProfileSchema,
  maxSignatureLength,
  type DetailProfileValues,
} from '@/features/account/models/schema'
import { useProfileStore } from '@/features/account/stores/profile'
import { useText } from '@/locales'

// genderValues mirrors the check constraint on user_profiles.gender, including the empty default.
const genderValues = ['', 'male', 'female', 'other'] as const

// emptyValues is what the clear action writes: every column back to the empty default the table defines.
const emptyValues: DetailProfileValues = {
  nickname: '',
  phone: '',
  email: '',
  gender: '',
  signature: '',
}

// DetailProfileSection holds the user_profiles columns the base profile card leaves out: nickname, phone, email,
// gender and signature. It follows the same shape as the base card - a toggle to edit, a clear action, and fields
// that stay read only until the mode is on - so the two read as one dialog.
export function DetailProfileSection() {
  const text = useText()
  const messages = text.account.detailProfile
  const loadFailed = text.account.errors.loadFailed
  const saveFailed = text.account.errors.saveFailed
  const profile = useProfileStore((state) => state.profile)
  const load = useProfileStore((state) => state.load)
  const save = useProfileStore((state) => state.save)
  const [editMode, setEditMode] = useState(false)
  const [cardError, setCardError] = useState('')
  const { register, control, formState, reset, handleSubmit, clearErrors } =
    useForm<DetailProfileValues>({
      resolver: zodResolver(detailProfileSchema),
      defaultValues: emptyValues,
      mode: 'onBlur',
    })

  // The signature counter reads the live value, so the cap is visible while typing rather than on submit.
  const signatureLength = useWatch({ control, name: 'signature' })?.length ?? 0

  useEffect(() => {
    load().catch(() => setCardError(loadFailed))
  }, [load, loadFailed])

  useEffect(() => {
    if (!profile) {
      return
    }
    reset({
      nickname: profile.nickname,
      phone: profile.phone,
      email: profile.email,
      gender: profile.gender,
      signature: profile.signature,
    })
  }, [profile, reset])

  const genderLabels: Record<(typeof genderValues)[number], string> = {
    '': messages.genderUnknown,
    male: messages.genderMale,
    female: messages.genderFemale,
    other: messages.genderOther,
  }

  const handleClear = () => {
    clearErrors()
    setCardError('')
    reset(emptyValues)
  }

  const submit = handleSubmit(
    async (values) => {
      setCardError('')
      try {
        await save(values)
        alertService.success(
          text.account.alerts.detailSuccess.title,
          text.account.alerts.detailSuccess.content,
        )
        setEditMode(false)
      } catch {
        setCardError(saveFailed)
        alertService.fail(
          text.account.alerts.detailFailed.title,
          text.account.alerts.detailFailed.content,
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
      <div className="flex max-w-sm flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nickname">{messages.nicknameLabel}</Label>
          <Input
            id="nickname"
            placeholder={messages.nicknamePlaceholder}
            disabled={!editMode}
            {...register('nickname')}
          />
          <FieldError errors={[formState.errors.nickname]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="phone">{messages.phoneLabel}</Label>
          <Input
            id="phone"
            inputMode="tel"
            autoComplete="tel"
            placeholder={messages.phonePlaceholder}
            disabled={!editMode}
            {...register('phone')}
          />
          <FieldError errors={[formState.errors.phone]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">{messages.emailLabel}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={messages.emailPlaceholder}
            disabled={!editMode}
            {...register('email')}
          />
          <FieldError errors={[formState.errors.email]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="gender">{messages.genderLabel}</Label>
          <Controller
            control={control}
            name="gender"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(next) => {
                  if (typeof next === 'string') {
                    field.onChange(next)
                  }
                }}
                disabled={!editMode}
              >
                {/* A width of its own: sized to the longest option, the trigger keeps still when the choice
                    changes instead of resizing under the pointer. */}
                <SelectTrigger id="gender" className="w-32">
                  <SelectValue />
                </SelectTrigger>
                {/* Dropdown style: the popup aligns to the trigger edge instead of overlapping it. */}
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {genderValues.map((value) => (
                      <SelectItem key={value || 'unknown'} value={value}>
                        {genderLabels[value]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
          />
          <FieldError errors={[formState.errors.gender]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signature">{messages.signatureLabel}</Label>
          {/* The box keeps its own height and scrolls inside: a growing box would stretch the card, which is the one
              thing the card is told never to do. */}
          <InputGroup>
            <InputGroupTextarea
              id="signature"
              className="h-20 flex-none field-sizing-fixed resize-none overflow-y-auto"
              maxLength={maxSignatureLength}
              placeholder={messages.signaturePlaceholder}
              disabled={!editMode}
              {...register('signature')}
            />
            <InputGroupAddon align="block-end" className="justify-end">
              <InputGroupText>
                {signatureLength}/{maxSignatureLength}
              </InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldError errors={[formState.errors.signature]} />
        </div>
        <FieldError>{cardError}</FieldError>
      </div>
    </SettingGroupCard>
  )
}

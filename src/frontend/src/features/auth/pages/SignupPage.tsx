import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useFieldHints } from '@/features/auth/hooks/useFieldHints'
import { AuthLayout } from '@/features/auth/layouts/AuthLayout'
import { alertService } from '@/features/alerts/libs/alert'
import { useText } from '@/locales'
import { signupSchema, type SignupInput } from '@/services/auth'
import { sessionService } from '@/services/session'

// SignupPage creates the account. The fields validate on submit, so the screen stays quiet until the person asks for
// an account, and each hint sits under the field that failed.
export function SignupPage() {
  const text = useText()
  const navigate = useNavigate()
  const { register, handleSubmit, formState, watch } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema()),
    defaultValues: { name: '', email: '', password: '', confirm: '' },
    mode: 'onSubmit',
  })
  const isHintHidden = useFieldHints(watch, formState.submitCount)

  // Each hint is read once here so the message under a field is the only thing that reports what is wrong: the label
  // and the box keep their ordinary colours while it is shown.
  const nameError = isHintHidden('name') ? undefined : formState.errors.name
  const emailError = isHintHidden('email') ? undefined : formState.errors.email
  const passwordError = isHintHidden('password') ? undefined : formState.errors.password
  const confirmError = isHintHidden('confirm') ? undefined : formState.errors.confirm

  const onSubmit = handleSubmit(
    async (values) => {
      try {
        // Registration only creates the account. The person is sent to the sign in form and enters the password there,
        // so nothing is written locally and the shell stays locked until a real sign in succeeds.
        await sessionService.register({
          uname: values.name,
          account: values.email,
          password: values.password,
        })
        alertService.success(
          text.auth.alerts.signupSuccess.title,
          text.auth.alerts.signupSuccess.content,
        )
        await navigate({ to: '/login' })
      } catch {
        alertService.fail(text.auth.alerts.signupFailed.title, text.auth.alerts.signupFailed.content)
      }
    },
    () => {
      alertService.warn(text.common.alerts.invalidForm.title, text.common.alerts.invalidForm.content)
    },
  )

  return (
    <AuthLayout>
      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">{text.auth.signup.title}</h1>
            <p className="text-sm text-balance text-muted-foreground">
              {text.auth.signup.description}
            </p>
          </div>
          <Field>
            <FieldLabel htmlFor="name">{text.auth.signup.nameLabel}</FieldLabel>
            <Input
              id="name"
              type="text"
              autoComplete="name"
              className="bg-background"
              {...register('name')}
            />
            <FieldError errors={[nameError]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="email">{text.auth.signup.accountLabel}</FieldLabel>
            <Input
              id="email"
              type="email"
              placeholder={text.auth.signup.accountPlaceholder}
              autoComplete="email"
              className="bg-background"
              {...register('email')}
            />
            <FieldError errors={[emailError]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">{text.auth.signup.passwordLabel}</FieldLabel>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              className="bg-background"
              {...register('password')}
            />
            <FieldDescription>{text.auth.signup.passwordHint}</FieldDescription>
            <FieldError errors={[passwordError]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="confirm-password">{text.auth.signup.confirmLabel}</FieldLabel>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              className="bg-background"
              {...register('confirm')}
            />
            <FieldError errors={[confirmError]} />
          </Field>
          <Field>
            <Button type="submit" disabled={formState.isSubmitting}>
              {text.auth.signup.submit}
            </Button>
          </Field>
          <FieldSeparator>{text.auth.signup.separator}</FieldSeparator>
          <Field>
            <Button variant="outline" type="button">
              {text.auth.signup.github}
            </Button>
            <FieldDescription className="px-6 text-center">
              {text.auth.signup.hasAccount}{' '}
              <Link to="/login" className="underline underline-offset-4">
                {text.auth.signup.loginLink}
              </Link>
            </FieldDescription>
          </Field>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}

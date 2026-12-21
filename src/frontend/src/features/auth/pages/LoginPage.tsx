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
import { alertService } from '@/features/alerts/libs/alert'
import { AuthLayout } from '@/features/auth/layouts/AuthLayout'
import { writeAuth } from '@/features/auth/libs/session'
import { useText } from '@/locales'
import { sessionService } from '@/services/session'
import { loginSchema, type LoginInput } from '@/services/auth'

// LoginPage validates with Zod through React Hook Form and hands the payload to the auth service.
//
// The form is quiet until it is submitted: pressing sign in is what asks for the fields, and each hint then sits
// under the field that failed. Clearing a field removes its hint again, so a box being filled is not nagged.
export function LoginPage() {
  const text = useText()
  const navigate = useNavigate()
  const { register, handleSubmit, formState, watch } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema()),
    defaultValues: { email: '', password: '' },
    mode: 'onSubmit',
  })
  const isHintHidden = useFieldHints(watch, formState.submitCount)

  const emailError = isHintHidden('email') ? undefined : formState.errors.email
  const passwordError = isHintHidden('password') ? undefined : formState.errors.password

  const onSubmit = handleSubmit(
    async (values) => {
      try {
        const session = await sessionService.login({ account: values.email, password: values.password })
        writeAuth({ uid: session.uid, account: session.account })
        alertService.success(
          text.auth.alerts.loginSuccess.title,
          text.auth.alerts.loginSuccess.content,
        )
        await navigate({ to: '/' })
      } catch {
        alertService.fail(text.auth.alerts.loginFailed.title, text.auth.alerts.loginFailed.content)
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
            <h1 className="text-2xl font-bold">{text.auth.login.title}</h1>
            <p className="text-sm text-balance text-muted-foreground">
              {text.auth.login.description}
            </p>
          </div>
          <Field>
            <FieldLabel htmlFor="email">{text.auth.login.accountLabel}</FieldLabel>
            <Input
              id="email"
              type="email"
              placeholder={text.auth.login.accountPlaceholder}
              autoComplete="email"
              className="bg-background"
              {...register('email')}
            />
            <FieldError errors={[emailError]} />
          </Field>
          <Field>
            <div className="flex items-center">
              <FieldLabel htmlFor="password">{text.auth.login.passwordLabel}</FieldLabel>
              <a href="#" className="ml-auto text-sm underline-offset-4 hover:underline">
                {text.auth.login.forgotPassword}
              </a>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              className="bg-background"
              {...register('password')}
            />
            <FieldDescription>{text.auth.login.passwordHint}</FieldDescription>
            <FieldError errors={[passwordError]} />
          </Field>
          <Field>
            <Button type="submit" disabled={formState.isSubmitting}>
              {text.auth.login.submit}
            </Button>
          </Field>
          <FieldSeparator>{text.auth.login.separator}</FieldSeparator>
          <Field>
            <Button variant="outline" type="button">
              {text.auth.login.github}
            </Button>
            <FieldDescription className="text-center">
              {text.auth.login.noAccount}{' '}
              <Link to="/signup" className="underline underline-offset-4">
                {text.auth.login.signupLink}
              </Link>
            </FieldDescription>
          </Field>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}

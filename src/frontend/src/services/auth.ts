import { z } from 'zod'
import { currentText } from '@/locales'

// loginSchema is the single source of truth for the login form. It is built per call so the messages follow
// the active locale instead of freezing the one that happened to load first.
//
// The sign in itself goes through sessionService: this file only describes the shape the form validates.
export function loginSchema() {
  const errors = currentText().auth.errors
  return z.object({
    email: z.email(errors.invalidAccount),
    password: z.string().min(8, errors.shortPassword),
  })
}

// signupSchema describes the registration form. The confirmation is a separate field here because the two passwords
// are typed twice on the same screen: the mismatch belongs to the confirmation field, which is the one that is wrong.
export function signupSchema() {
  const errors = currentText().auth.errors
  return z
    .object({
      name: z.string().trim().min(1, errors.nameRequired),
      email: z.email(errors.invalidAccount),
      password: z.string().min(8, errors.shortPassword),
      confirm: z.string().min(1, errors.confirmRequired),
    })
    .refine((values) => values.password === values.confirm, {
      message: errors.passwordMismatch,
      path: ['confirm'],
    })
}

export type LoginSchema = ReturnType<typeof loginSchema>

export type LoginInput = z.infer<LoginSchema>

export type SignupSchema = ReturnType<typeof signupSchema>

export type SignupInput = z.infer<SignupSchema>

import { z } from 'zod'
import { currentText } from '@/locales'

// minPasswordLength is the smallest password the backend accepts.
const minPasswordLength = 8

// profileSchema validates the three identity fields of the profile section.
export const profileSchema = z.object({
  uid: z.string().min(1, currentText().account.errors.uidRequired),
  uname: z.string().min(1, currentText().account.errors.nameRequired),
  uaccount: z.string().min(1, currentText().account.errors.accountRequired),
})

export type ProfileValues = z.infer<typeof profileSchema>

// securitySchema requires the new password to be long enough and repeated exactly once. The mismatch is
// reported on the confirmation field so the message sits next to the input that is wrong.
export const securitySchema = z
  .object({
    oldPassword: z.string().min(1, currentText().account.errors.oldPasswordRequired),
    newPassword: z.string().min(minPasswordLength, currentText().account.errors.shortPassword),
    checkPassword: z.string().min(minPasswordLength, currentText().account.errors.shortPassword),
  })
  .refine((values) => values.newPassword === values.checkPassword, {
    message: currentText().account.errors.passwordMismatch,
    path: ['checkPassword'],
  })

export type SecurityValues = z.infer<typeof securitySchema>

// maxSignatureLength caps the signature box; the counter in the card reads the same number.
export const maxSignatureLength = 80

// phonePattern accepts the characters a dial plan needs, so a pasted number survives while letters do not. An
// empty field stays valid: the column defaults to an empty string.
const phonePattern = /^[0-9+\-\s()]*$/

// detailProfileSchema covers the user_profiles columns the base card does not show. The gender union mirrors the
// check constraint on the table, so a value that passes here is one the database would also take.
export const detailProfileSchema = z.object({
  nickname: z.string().trim(),
  phone: z.string().trim().regex(phonePattern, currentText().account.errors.phoneFormat),
  email: z.string().trim(),
  gender: z.enum(['', 'male', 'female', 'other']),
  signature: z.string().trim().max(maxSignatureLength, currentText().account.errors.signatureTooLong),
})

export type DetailProfileValues = z.infer<typeof detailProfileSchema>

// deleteAccountSchema guards the confirmation dialog. The field is required here; whether the password is the right
// one is the backend's answer, not a local rule.
export const deleteAccountSchema = z.object({
  password: z.string().min(1, currentText().account.errors.passwordRequired),
})

export type DeleteAccountValues = z.infer<typeof deleteAccountSchema>

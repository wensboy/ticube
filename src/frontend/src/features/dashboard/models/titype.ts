import { z } from 'zod'
import type { Dictionary } from '@/locales'

type TitypeMessages = Dictionary['dashboard']['titype']

// maxNameLength and the sibling caps keep a new row inside the width the switcher and the header reserve. They are
// counts, not wording, so they stay here instead of the dictionary, and every line that quotes a cap builds it from
// these instead of repeating the number.
export const maxNameLength = 24
const maxDescriptionLength = 40

// buildCreateTitypeSchema validates the fields the add dialog collects. It takes the messages rather than reading
// the dictionary itself so a locale switch rebuilds the error text instead of freezing the first one.
export function buildCreateTitypeSchema(messages: TitypeMessages) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, messages.errors.nameRequired)
      .max(maxNameLength, messages.errors.nameTooLong(maxNameLength)),
    description: z
      .string()
      .trim()
      .max(maxDescriptionLength, messages.errors.descriptionTooLong(maxDescriptionLength)),
    // shortcut is read from a key press, never typed: the reader bounds the label, so a length rule here could
    // only reject a value the form itself produced.
    shortcut: z.string(),
    // icon carries the uploaded file as a data URL. The format is checked when the file is picked, so an empty
    // string here simply means "keep the built in mark".
    icon: z.string(),
  })
}

export type CreateTitypeValues = z.infer<ReturnType<typeof buildCreateTitypeSchema>>

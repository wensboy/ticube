import { z } from 'zod'
import type { Dictionary } from '@/locales'

type QuestionTypeMessages = Dictionary['dashboard']['questionType']

// maxNameLength and the sibling caps keep a new row inside the width the switcher and the header reserve. They are
// counts, not wording, so they stay here instead of the dictionary, and every line that quotes a cap builds it from
// these instead of repeating the number.
export const maxNameLength = 24
const maxDescriptionLength = 40

// buildCreateQuestionTypeSchema validates the fields the add dialog collects. It takes the messages rather than reading
// the dictionary itself so a locale switch rebuilds the error text instead of freezing the first one.
//
// takenKeys are the keys already in use. A key is the identifier a question bank's source questionType is matched against,
// so two rows sharing one would make the match ambiguous; the row being edited is left out of the list by the caller,
// which is what lets an edit keep its own key.
export function buildCreateQuestionTypeSchema(messages: QuestionTypeMessages, takenKeys: string[] = []) {
  return z.object({
    // key has no length cap: it is a bank's type name, not a label the interface has to fit.
    key: z
      .string()
      .trim()
      .min(1, messages.errors.keyRequired)
      .refine((value) => !takenKeys.includes(value), messages.errors.keyTaken),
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

export type CreateQuestionTypeValues = z.infer<ReturnType<typeof buildCreateQuestionTypeSchema>>

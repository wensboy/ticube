import { z } from 'zod'
import { QuestionTypeService as QuestionTypeBinding } from '../../../bindings/github.com/wensboy/ticube/backend/service/biz/questiontype'
import { readAuth } from '@/features/auth/libs/session'

/** QuestionTypeDto is one question type the practice surface can switch to. */
export type QuestionTypeDto = {
  /** key is the stable identifier the selection is stored under. */
  key: string
  /** name labels the row and the switcher trigger. The backend owns the wording. */
  name: string
  /** description is the one line note under the name in the trigger. */
  description: string
  /** icon is a URL loaded as-is; an empty string means the type has no mark of its own. */
  icon: string
  /** shortcut is the keyboard hint printed at the end of a row. */
  shortcut: string
  /** internal marks a built-in type from configuration instead of a user row. */
  internal: boolean
}

/** QuestionTypeListDto aggregates the user's question types and the built-in types in one answer. */
export type QuestionTypeListDto = {
  questionTypes: QuestionTypeDto[]
  /** enableInternal is the setting that decides whether the internal group is shown. */
  enableInternal: boolean
}

/** QuestionTypeInput is what the add dialog collects. */
export type QuestionTypeInput = {
  /**
   * key is the identifier the reader chooses. It is what a question bank's source questionType is matched against, so
   * it has to be the same string the bank uses - single.choice, program - and it is unique across the list.
   */
  key: string
  name: string
  description: string
  shortcut: string
  /** icon is the uploaded mark as a data URL; leaving it out means the type has no mark of its own. */
  icon?: string
}

// QuestionTypeService is the contract the shell depends on, independent of where the list comes from.
export interface QuestionTypeService {
  list(): Promise<QuestionTypeListDto>
  /** create appends one question type and answers with the row as the backend stored it. */
  create(input: QuestionTypeInput): Promise<QuestionTypeDto>
  /** update rewrites the editable fields of one row and answers with the stored row. */
  update(key: string, input: QuestionTypeInput): Promise<QuestionTypeDto>
  /** remove drops one row. A key the backend does not hold is not an error. */
  remove(key: string): Promise<void>
}

const questionTypeSchema = z.object({
  key: z.string(),
  name: z.string().default(''),
  description: z.string().default(''),
  icon: z.string().default(''),
  shortcut: z.string().default(''),
  internal: z.boolean().default(false),
})

const questionTypeListSchema = z.object({
  questionTypes: z
    .array(questionTypeSchema)
    .nullable()
    .transform((value) => value ?? []),
  enableInternal: z.boolean().default(false),
})

// ownerUID reads the signed in user the backend scopes every question type row to. The auth pair is stored locally
// and verified by the app shell, so the service wrapper can attach its uid without every component carrying it.
function ownerUID(): string {
  const auth = readAuth()
  if (!auth?.uid) {
    throw new Error('question type requires a signed in account')
  }
  return auth.uid
}

function parse<T extends z.ZodTypeAny>(schema: T, value: unknown, label: string): z.infer<T> {
  if (typeof value === 'string') {
    throw new Error(`question type ${label} failed: ${value}`)
  }
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    throw new Error(`question type ${label} rejected: ${parsed.error.message}`)
  }
  return parsed.data
}

// questionTypeService talks to the backend. Every row belongs to the signed in user, so the wrapper attaches uid and
// the zod schemas validate the process boundary for the switcher.
export const questionTypeService: QuestionTypeService = {
  async list() {
    return parse(questionTypeListSchema, await QuestionTypeBinding.ListQuestionTypes({ uid: ownerUID() }), 'list')
  },

  async create(input) {
    return parse(
      questionTypeSchema,
      await QuestionTypeBinding.CreateQuestionType({
        uid: ownerUID(),
        icon: input.icon ?? '',
        key: input.key,
        name: input.name,
        description: input.description,
        shortcut: input.shortcut,
      }),
      'create',
    )
  },

  async update(key, input) {
    return parse(
      questionTypeSchema,
      await QuestionTypeBinding.UpdateQuestionType({
        uid: ownerUID(),
        currentKey: key,
        icon: input.icon ?? '',
        key: input.key,
        name: input.name,
        description: input.description,
        shortcut: input.shortcut,
      }),
      'update',
    )
  },

  async remove(key) {
    await QuestionTypeBinding.DeleteQuestionType({ uid: ownerUID(), key })
  },
}

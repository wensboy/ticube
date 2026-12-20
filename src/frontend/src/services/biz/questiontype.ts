import { createQuestionType, listQuestionTypes, removeQuestionType, updateQuestionType } from '@/mocks'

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
  list(): Promise<QuestionTypeDto[]>
  /** create appends one question type and answers with the row as the backend stored it. */
  create(input: QuestionTypeInput): Promise<QuestionTypeDto>
  /** update rewrites the editable fields of one row and answers with the stored row. */
  update(key: string, input: QuestionTypeInput): Promise<QuestionTypeDto>
  /** remove drops one row. A key the backend does not hold is not an error. */
  remove(key: string): Promise<void>
}

// questionTypeService is the only place that knows whether the list is mocked. The switch lives in src/mocks, so no
// business component branches on it.
export const questionTypeService: QuestionTypeService = {
  async list() {
    return listQuestionTypes()
  },

  async create(input) {
    return createQuestionType(input)
  },

  async update(key, input) {
    return updateQuestionType(key, input)
  },

  async remove(key) {
    removeQuestionType(key)
  },
}

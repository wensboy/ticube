import type { BoardQuestionKind } from '@/features/board/models/question'

/**
 * A seed is what a question bank author writes: one text per language, one entry per option.
 *
 * It is deliberately not the shape the pages render. `build.ts` turns seeds into the two models the application uses -
 * a shelf row for the bank page and a question for the board - so the demo data can be read and edited by a person
 * without touching either model.
 */
export type SeedText = {
  /** en is the text the documents call the authored language. */
  en: string
  /** zh is the translation, written into the same documents as a second variant. */
  zh: string
}

/** SeedQuestion is one question of a source, before its documents exist. */
export type SeedQuestion = {
  /** id is the source scoped identifier the board header prints. */
  id: string
  questionType: BoardQuestionKind
  preceding: SeedText
  prompt: SeedText
  /** options are the answers a choice question offers, in order; empty for the written kinds. */
  options?: SeedText[]
  /** answer is the key: the indices of the correct options. */
  answer?: number[]
  /** remark is the question's own explanation, shown in the following drawer. */
  remark: string
  /** collected seeds the collection mark the source table shows. */
  collected?: boolean
  /** marked seeds the practice mark the source table shows. */
  marked?: boolean
  /** lastPracticed is when it was last answered, or null while it never was. */
  lastPracticed?: string | null
  /** practiceCount is how many times it was answered; zero is a value. */
  practiceCount?: number
}

/** SeedSource is one chapter or workbook inside a bank. */
export type SeedSource = {
  /** key is stable inside the bank and is what the board selects by. */
  key: string
  name: string
  description: string
  /** questionType labels the source row; a chapter may hold more than one kind of question. */
  questionType: string
  questions: SeedQuestion[]
}

/** SeedBank is one shelf entry: what the bank page lists. */
export type SeedBank = {
  key: string
  name: string
  description: string
  version: string
  author: string
  tags: string[]
  /** path is the directory the bank was imported from. */
  path: string
  /** extra holds the manifest's additional metadata, rendered as a table. */
  extra: Record<string, unknown>
  sources: SeedSource[]
}

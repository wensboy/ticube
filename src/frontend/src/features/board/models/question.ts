import type { JSONContent } from '@tiptap/react'

/** BoardQuestionKind is the answer shape a question expects. */
export type BoardQuestionKind =
  | 'single.choice'
  | 'multiple.choice'
  | 'judgement.choice'
  | 'descriptive'
  | 'program'

/** BoardQuestion is one practice question as the board draws it. */
export type BoardQuestion = {
  /** qsource and qchunk are the database ids used when recording analysis events. */
  qsource?: number
  qchunk?: number
  /** id is the source scoped identifier the header prints; a long one is what the truncation handles. */
  id: string
  /** questionType picks the answer nodes the following panel builds. */
  questionType: BoardQuestionKind
  /** preceding is the reference material shown beside the question. */
  preceding: string
  /** prompt is the stem the upper panel shows. */
  prompt: string
  /** following is the options of a choice question, empty for a judgement. */
  following: string[]
  /**
   * answer is the key: the indices of the options that count as correct. It is business data and never reaches the
   * document - what the document carries is the verdict each option is drawn with.
   */
  answer: number[]
  /**
   * precedingI18n, promptI18n and followingI18n carry the same text in other languages, keyed by BCP 47 tag. They are
   * what the documents turn into translation groups; a question without them is written in one language only.
   */
  precedingI18n?: Record<string, string>
  promptI18n?: Record<string, string>
  followingI18n?: Record<string, string[]>
  /**
   * docs are the four documents as a bank supplied them, already written and already translated. A question built
   * from a string list has none and the board writes them; an imported one has them and the board renders them as they
   * arrived, which is what keeps an imported bank looking like the bank it was.
   */
  docs?: {
    preceding?: JSONContent
    prompt?: JSONContent
    following?: JSONContent
    answer?: JSONContent
  }
  /**
   * remark is the question's own note: the explanation that belongs to the document - why a term is used this way,
   * what a condition means. It is written with the question, not by the reader, so it is shown and not edited.
   */
  remark: string
}

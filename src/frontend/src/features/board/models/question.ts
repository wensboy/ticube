/** BoardQuestionKind is the answer shape a question expects. */
export type BoardQuestionKind =
  | 'single.choice'
  | 'multiple.choice'
  | 'judgement'
  | 'descriptive'
  | 'program'

/** BoardQuestion is one practice question as the board draws it. */
export type BoardQuestion = {
  /** id is the source scoped identifier the header prints; a long one is what the truncation handles. */
  id: string
  /** titype picks the answer nodes the following panel builds. */
  titype: BoardQuestionKind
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
   * remark is the question's own note: the explanation that belongs to the document - why a term is used this way,
   * what a condition means. It is written with the question, not by the reader, so it is shown and not edited.
   */
  remark: string
}

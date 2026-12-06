import type { JSONContent } from '@tiptap/react'

/** BoardMark names the two toggles a question carries while it is on screen. */
export type BoardMark = 'collection' | 'mark'

/** PanelKey names the three blocks the canvas can show. The right column is not one of them: it holds the question
 * and its options, and only the two halves inside it can be closed. */
export type PanelKey = 'left' | 'up' | 'bottom'

/** PanelState says which of them are open. */
export type PanelState = Record<PanelKey, boolean>

/**
 * SwitchMode is how paging leaves the end of the queue.
 * - arrow-left-right: only a backwards step wraps, and it lands on the last question.
 * - arrow-right-left: only a forwards step wraps, and it lands on the first.
 * - rotate-ccw: both directions wrap.
 * - shuffle: any step picks another question at random.
 */
export type SwitchMode = 'arrow-left-right' | 'arrow-right-left' | 'rotate-ccw' | 'shuffle'

/** QuestionDocs are the rich text parts of one question, each seeded from the fixture on first open. */
export type QuestionDocs = {
  preceding?: JSONContent
  prompt?: JSONContent
  following?: JSONContent
}

/** SourceOption is one row of the source combobox: a source, with the bank it belongs to underneath. */
export type SourceOption = {
  /** value is the bank and source joined, because a source key is only unique inside its bank. */
  value: string
  /** label is the source name, printed on the first line. */
  label: string
  /** bank is the owning bank's name, printed underneath. */
  bank: string
}

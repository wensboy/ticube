import type { JSONContent } from '@tiptap/react'
import type { BoardQuestion } from '@/features/board/models/question'

/** Verdict is how one option is drawn once the answer has been checked. */
export type Verdict = 'correct' | 'wrong' | 'missing'

/** choiceListTypes are the nodes whose items are options the reader picks from. */
const choiceListTypes = ['singleChoiceList', 'multipleChoiceList', 'judgementList']

/**
 * selectedIndices reads the reader's picks out of the answer document.
 *
 * The document is the record of what was clicked: an item carries `selected`, and the answer key never appears here.
 * Index is the item's position within its list, which is also the index the key uses.
 */
export function selectedIndices(doc: JSONContent | null): number[] {
  const list = doc?.content?.find((node) => choiceListTypes.includes(node.type ?? ''))
  if (!list?.content) {
    return []
  }
  return list.content.flatMap((item, index) => (item.attrs?.selected ? [index] : []))
}

/**
 * answerIndices reads the answer key out of an answer document.
 *
 * A bank that ships an answer document writes the key as the verdict on each option instead of as a numeric list; the
 * index is the item's position in its list, which is the same index verdictsFor compares against.
 */
export function answerIndices(doc: JSONContent | null | undefined): number[] {
  const list = doc?.content?.find((node) => choiceListTypes.includes(node.type ?? ''))
  if (!list?.content) {
    return []
  }
  return list.content.flatMap((item, index) => (item.attrs?.verdict === 'correct' ? [index] : []))
}

/**
 * verdictsFor compares the reader's picks with the key and says how each option should be drawn.
 *
 * A single answer question has two outcomes: the pick was the key, or it was not, and in the second case the key is
 * shown as well - the reader needs to see what the answer was. A multiple answer question has more outcomes, because
 * a set can fall short of the key, match it, or overshoot it, and each deserves its own reading:
 *
 *   picked ⊊ key      every pick is right, and the ones not picked are shown as missing
 *   picked = key      every pick is right
 *   picked ⊄ key      the key is shown as right, and every pick outside it as wrong
 *
 * The last line covers the two remaining cases - overlapping and disjoint - because they are the same statement about
 * the same two sets: whatever is in the key is correct, whatever the reader added is not.
 */
export function verdictsFor(question: BoardQuestion, picked: number[]): Record<number, Verdict> {
  const key = new Set(question.answer)
  const chosen = new Set(picked)
  const verdicts: Record<number, Verdict> = {}

  if (question.questionType === 'single.choice' || question.questionType === 'judgement.choice') {
    if (chosen.size === 0) {
      return verdicts
    }
    const [pick] = [...chosen]
    if (key.has(pick)) {
      verdicts[pick] = 'correct'
      return verdicts
    }
    verdicts[pick] = 'wrong'
    key.forEach((index) => {
      verdicts[index] = 'correct'
    })
    return verdicts
  }

  const missing = [...key].filter((index) => !chosen.has(index))
  const extra = [...chosen].filter((index) => !key.has(index))

  // Every pick is inside the key: right, and whatever is left of the key is what the reader missed.
  if (extra.length === 0) {
    chosen.forEach((index) => {
      verdicts[index] = 'correct'
    })
    missing.forEach((index) => {
      verdicts[index] = 'missing'
    })
    return verdicts
  }

  // Something was picked that is not in the key: the key is right, the additions are wrong.
  key.forEach((index) => {
    verdicts[index] = 'correct'
  })
  extra.forEach((index) => {
    verdicts[index] = 'wrong'
  })
  return verdicts
}

/**
 * withVerdicts returns the answer document with the verdict written onto each option.
 *
 * The document is rebuilt rather than patched in place: the answer panel and the following panel both render from the
 * same value, and a new document is what makes the editor pick the change up. The key itself never enters it.
 */
export function withVerdicts(doc: JSONContent, verdicts: Record<number, Verdict>): JSONContent {
  return {
    ...doc,
    content: doc.content?.map((node) => {
      if (!choiceListTypes.includes(node.type ?? '')) {
        return node
      }
      return {
        ...node,
        content: node.content?.map((item, index) => ({
          ...item,
          attrs: { ...item.attrs, verdict: verdicts[index] ?? null },
        })),
      }
    }),
  }
}

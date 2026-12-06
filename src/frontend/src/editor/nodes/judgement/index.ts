import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import { JudgementChoiceView } from '@/editor/nodes/judgement/JudgementChoiceView'

/**
 * JudgementChoice is a judgement question: the statement is the stem, so the only content here is the answer itself.
 *
 * It is an atom on purpose - it holds no prose, so it needs no contentDOM - and `answer` is the stored value:
 * 'true', 'false', or null while unanswered.
 */
export const JudgementChoice = Node.create({
  name: 'judgementChoice',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      answer: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-answer'),
        renderHTML: (attributes) => (attributes.answer ? { 'data-answer': attributes.answer } : {}),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-boolean-choice]' }]
  },

  // A leaf: no hole for content, unlike the choice lists.
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-boolean-choice': '' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(JudgementChoiceView)
  },
})

/** judgementChoiceExtensions carries the single node a judgement question needs. */
export const judgementChoiceExtensions = [JudgementChoice]

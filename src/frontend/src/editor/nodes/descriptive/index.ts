import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import {
  keepsAnswerBoundary,
  selectsNothingOnEmpty,
} from '@/editor/nodes/shared/answerBoundary'
import { DescriptiveAnswerView } from '@/editor/nodes/descriptive/DescriptiveAnswerView'

/**
 * DescriptiveAnswer is the area an open question is answered in: short answer, calculation, or a longer explanation.
 *
 * It is a content node - blocks inside - because the answer is prose, and prose belongs in the document where the
 * caret, the slash menu and undo already work. The node view only supplies the frame and the scrolling.
 */
export const DescriptiveAnswer = Node.create({
  name: 'descriptiveAnswer',
  group: 'block',
  content: 'block+',
  defining: true,

  parseHTML() {
    // A writing area is not made by pasting: a copy carries its own bar and its own frame, and pasting one back would
    // put a second bar under the first. The document creates it; the clipboard cannot.
    return []
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-descriptive-answer': '' }), 0]
  },

  addKeyboardShortcuts() {
    // The frame is part of the question, not something the caret can delete on its way to the line above.
    const guard = keepsAnswerBoundary(['descriptiveAnswer'])
    return { Backspace: guard, Delete: guard, 'Mod-a': selectsNothingOnEmpty() }
  },

  addNodeView() {
    return ReactNodeViewRenderer(DescriptiveAnswerView)
  },
})

/** descriptiveAnswerExtensions carries the single node an open question needs. */
export const descriptiveAnswerExtensions = [DescriptiveAnswer]

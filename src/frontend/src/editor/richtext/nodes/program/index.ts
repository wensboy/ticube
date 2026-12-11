import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import {
  keepsAnswerBoundary,
  selectsNothingOnEmpty,
} from '@/editor/richtext/nodes/shared/answerBoundary'
import { ProgramAnswerView } from '@/editor/richtext/nodes/program/ProgramAnswerView'

/**
 * ProgramAnswer is the area a programming question is answered in.
 *
 * The content is still document blocks - a code block above all - so the answer is stored and edited with everything
 * else rather than in a second editor with its own state.
 */
export const ProgramAnswer = Node.create({
  name: 'programAnswer',
  group: 'block',
  content: 'block+',
  defining: true,

  parseHTML() {
    // A writing area is not made by pasting: a copy carries its own bar and its own frame, and pasting one back would
    // put a second bar under the first. The document creates it; the clipboard cannot.
    return []
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-program-answer': '' }), 0]
  },

  addKeyboardShortcuts() {
    // The frame is part of the question, not something the caret can delete on its way to the line above.
    const guard = keepsAnswerBoundary(['programAnswer'])
    return { Backspace: guard, Delete: guard, 'Mod-a': selectsNothingOnEmpty() }
  },

  addNodeView() {
    return ReactNodeViewRenderer(ProgramAnswerView)
  },
})

/** programAnswerExtensions carries the single node a programming question needs. */
export const programAnswerExtensions = [ProgramAnswer]

import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import { SingleChoiceItemView } from '@/editor/nodes/single-choice/SingleChoiceItemView'

/**
 * SingleChoiceList holds the options of a single choice question.
 *
 * The options are children of the document rather than data on one node: keeping them as nodes means the caret can
 * enter an option, the bubble menu works over its text, and undo behaves as it does in prose.
 */
export const SingleChoiceList = Node.create({
  name: 'singleChoiceList',
  group: 'block',
  content: 'singleChoiceItem+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-single-choice-list]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-single-choice-list': '' }), 0]
  },
})

/** SingleChoiceItem is one option; `selected` marks it as the answer, and only one item may carry it. */
export const SingleChoiceItem = Node.create({
  name: 'singleChoiceItem',
  content: 'paragraph',
  defining: true,

  addAttributes() {
    return {
      label: {
        default: 'A',
        parseHTML: (element) => element.getAttribute('data-label') ?? 'A',
        renderHTML: (attributes) => ({ 'data-label': attributes.label }),
      },
      selected: {
        default: false,
        parseHTML: (element) => element.hasAttribute('data-selected'),
        renderHTML: (attributes) => (attributes.selected ? { 'data-selected': 'true' } : {}),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-single-choice-item]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-single-choice-item': '' }), 0]
  },

  addNodeView() {
    // ReactNodeViewRenderer owns the ProseMirror lifecycle - update, stopEvent, ignoreMutation - so the component only
    // describes the marking and the interaction.
    return ReactNodeViewRenderer(SingleChoiceItemView)
  },
})

/** singleChoiceExtensions are the two nodes a single choice question needs. */
export const singleChoiceExtensions = [SingleChoiceList, SingleChoiceItem]

import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import { MultipleChoiceItemView } from '@/editor/nodes/multiple-choice/MultipleChoiceItemView'

/** MultipleChoiceList holds the options of a multiple choice question. */
export const MultipleChoiceList = Node.create({
  name: 'multipleChoiceList',
  group: 'block',
  content: 'multipleChoiceItem+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-multiple-choice-list]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-multiple-choice-list': '' }), 0]
  },
})

/** MultipleChoiceItem is one option; several items may carry `selected`, which is the whole difference to single. */
export const MultipleChoiceItem = Node.create({
  name: 'multipleChoiceItem',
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
    return [{ tag: 'div[data-multiple-choice-item]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-multiple-choice-item': '' }), 0]
  },

  addNodeView() {
    return ReactNodeViewRenderer(MultipleChoiceItemView)
  },
})

/** multipleChoiceExtensions are the two nodes a multiple choice question needs. */
export const multipleChoiceExtensions = [MultipleChoiceList, MultipleChoiceItem]

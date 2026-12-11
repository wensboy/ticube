import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import { MultipleChoiceItemView } from '@/editor/richtext/nodes/multiple-choice/MultipleChoiceItemView'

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
      /**
       * annotatable says whether the option's own text may be selected and marked up. A choice usually carries prose
       * worth emphasising; a judgement carries a bare True or False, where a highlight would only be noise.
       */
      annotatable: {
        default: true,
        parseHTML: (element) => element.getAttribute('data-annotatable') !== 'false',
        renderHTML: (attributes) => ({
          'data-annotatable': String(attributes.annotatable !== false),
        }),
      },
      /**
       * verdict is how the option is drawn once the answer has been checked: correct, wrong, or one the reader missed.
       * It is a display attribute - the key itself stays in the business layer, and a document that has never been
       * checked carries null.
       */
      verdict: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-verdict') ?? null,
        renderHTML: (attributes) =>
          attributes.verdict ? { 'data-verdict': String(attributes.verdict) } : {},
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

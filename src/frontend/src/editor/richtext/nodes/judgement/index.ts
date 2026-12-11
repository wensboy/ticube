import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import { JudgementItemView } from '@/editor/richtext/nodes/judgement/JudgementItemView'

/**
 * JudgementList holds the two answers a judgement question offers.
 *
 * It is a list rather than a single node for the same reason the choice families are: the options are content, they
 * carry their own text, and the document should say what the reader sees. The statement is the stem, so nothing else
 * lives here.
 */
export const JudgementList = Node.create({
  name: 'judgementList',
  group: 'block',
  content: 'judgementItem+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-judgement-list]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-judgement-list': '' }), 0]
  },
})

/**
 * JudgementItem is one answer of a judgement question.
 *
 * Its attributes are structural only - which label it shows and whether it is marked - exactly like the choice items.
 * Whether a mark is *correct* is business data: it belongs to the question's answer model, not to the document that
 * draws the options.
 */
export const JudgementItem = Node.create({
  name: 'judgementItem',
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
       * annotatable is off here, unlike the other two choice families: the option holds a bare True or False, so there
       * is nothing in it worth highlighting. The flag is the same one, so the behaviour is decided by the document
       * rather than by the node type.
       */
      annotatable: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-annotatable') === 'true',
        renderHTML: (attributes) => ({
          'data-annotatable': String(attributes.annotatable === true),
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
    return [{ tag: 'div[data-judgement-item]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-judgement-item': '' }), 0]
  },

  addNodeView() {
    return ReactNodeViewRenderer(JudgementItemView)
  },
})

/** judgementExtensions carries the list and its items. */
export const judgementExtensions = [JudgementList, JudgementItem]

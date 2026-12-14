import { mergeAttributes, Node } from '@tiptap/react'

/**
 * I18nText is the smallest translatable unit: a run of words written in one language.
 *
 * It is a node rather than a mark because the language belongs to the words, not to whatever is typed next to them; a
 * mark would be inherited by the next keystroke and turn the following sentence into a translation of the wrong thing.
 */
export const I18nText = Node.create({
  name: 'i18nText',
  group: 'inline',
  inline: true,
  content: 'text*',

  addAttributes() {
    return {
      lang: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-lang') ?? '',
        renderHTML: (attributes) => ({ 'data-lang': String(attributes.lang ?? '') }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-lang]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0]
  },
})

/**
 * I18nParagraph is a paragraph with a language.
 *
 * Its content may be plain text, in which case the paragraph carries the language for the whole line, or spans of
 * I18nText when a line mixes a translated sentence with a term that stays as it is.
 *
 * It is not isolating. A press at the start of the block after it must pull that block's text onto the end of this
 * line, exactly as two ordinary paragraphs would: refusing the join turned one Backspace into "select the block above",
 * and the next one into deleting it.
 */
export const I18nParagraph = Node.create({
  name: 'i18nParagraph',
  group: 'block',
  content: '(text | i18nText)*',
  defining: true,

  addAttributes() {
    return {
      lang: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-lang') ?? '',
        renderHTML: (attributes) => ({ 'data-lang': String(attributes.lang ?? '') }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'p[data-lang]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['p', mergeAttributes(HTMLAttributes), 0]
  },
})

/**
 * I18nGroup holds one variant of the same thing per language, and exactly one of them is drawn.
 *
 * It is a switch rather than a container, and it carries no view: the filter that selects a language unwraps it, so the
 * editor is handed the chosen variant and never has to know that other languages exist.
 */
export const I18nGroup = Node.create({
  name: 'i18nGroup',
  group: 'block',
  // Paragraphs only. ProseMirror refuses one content expression that mixes block and inline types, so a group of
  // spans cannot be the same node; a paragraph that mixes languages does it inside itself, with I18nText.
  content: 'i18nParagraph+',
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-i18n-group]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-i18n-group': '' }), 0]
  },
})

/** i18nExtensions carries the group and the two variants it can hold. */
export const i18nExtensions = [I18nGroup, I18nParagraph, I18nText]

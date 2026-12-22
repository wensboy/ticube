import { mergeAttributes, Node } from '@tiptap/react'

/**
 * Remark is the question's own note inside the following document.
 *
 * It is a block of its own so a bank can ship the note alongside the answer while the board decides when to show it.
 * Its content is limited to prose, formulas and translated text: the note is read, not authored in place.
 */
export const Remark = Node.create({
  name: 'remark',
  group: 'block',
  content: '(paragraph | blockMath | i18nGroup | i18nParagraph)+',
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-remark]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-remark': '' }), 0]
  },
})

/** remarkExtensions carries the remark node. */
export const remarkExtensions = [Remark]

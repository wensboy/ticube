// KaTeX ships its own stylesheet; importing it here keeps the dependency and the rule that needs it together, instead
// of expecting every host to remember the import.
import 'katex/dist/katex.min.css'
import { BlockMath, InlineMath } from '@tiptap/extension-mathematics'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { MathView } from '@/editor/richtext/nodes/mathematics/MathView'

/**
 * Math comes in two shapes, and the pair is kept together because they are one feature with two placements.
 *
 * InlineMath sits inside a sentence - a symbol, a short expression. BlockMath takes a line of its own, which is what a
 * derivation step needs. Both render with KaTeX and store LaTeX, and both borrow the same view: a press turns the
 * formula into its source, Enter renders it again.
 */
export const InlineMathematics = InlineMath.extend({
  // Non-static formulas can be dragged to another position; the node view only attaches a drag handle to those.
  draggable: true,

  addAttributes() {
    return {
      ...this.parent?.(),
      // static marks a formula the document places: it renders and nothing else. Inserted formulas stay editable.
      static: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-static') === 'true',
        renderHTML: (attributes) =>
          attributes.static ? { 'data-static': 'true' } : {},
      },
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathView)
  },
})

export const BlockMathematics = BlockMath.extend({
  // Non-static formulas can be dragged to another position; the node view only attaches a drag handle to those.
  draggable: true,

  addAttributes() {
    return {
      ...this.parent?.(),
      static: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-static') === 'true',
        renderHTML: (attributes) =>
          attributes.static ? { 'data-static': 'true' } : {},
      },
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathView)
  },
})

/** mathematicsExtensions carries the inline and the block formula. */
export const mathematicsExtensions = [InlineMathematics, BlockMathematics]

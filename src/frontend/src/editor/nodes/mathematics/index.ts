// KaTeX ships its own stylesheet; importing it here keeps the dependency and the rule that needs it together, instead
// of expecting every host to remember the import.
import 'katex/dist/katex.min.css'
import { BlockMath, InlineMath } from '@tiptap/extension-mathematics'

/**
 * Math comes in two shapes, and the pair is kept together because they are one feature with two placements.
 *
 * InlineMath sits inside a sentence - a symbol, a short expression. BlockMath takes a line of its own, which is what a
 * derivation step needs. Both render with KaTeX and store LaTeX, so the same formula can be re-rendered anywhere.
 */
export const InlineMathematics = InlineMath
export const BlockMathematics = BlockMath

/** mathematicsExtensions carries the inline and the block formula. */
export const mathematicsExtensions = [InlineMathematics, BlockMathematics]

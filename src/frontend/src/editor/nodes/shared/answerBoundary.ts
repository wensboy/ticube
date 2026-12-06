import type { Editor } from '@tiptap/react'

/**
 * keepsAnswerBoundary builds a Backspace handler that refuses to delete the answer node itself.
 *
 * The caret at the very first position inside the answer has nothing to delete within it, so ProseMirror carries on
 * to the boundary and merges the node away - the dashed frame the answer is drawn in disappears with it. Stopping the
 * press at that one position keeps the frame around for as long as the question is open.
 */
export function keepsAnswerBoundary(nodeNames: string[]) {
  return ({ editor }: { editor: Editor }) => {
    const { $from, empty } = editor.state.selection
    if (!empty) {
      return false
    }
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if (!nodeNames.includes($from.node(depth).type.name)) {
        continue
      }
      // before(depth) is the position of the node; its content starts one further in.
      return $from.pos === $from.before(depth) + 1
    }
    return false
  }
}

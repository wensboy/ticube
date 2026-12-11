import { Extension } from '@tiptap/react'
import type { Editor } from '@tiptap/react'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, TextSelection } from '@tiptap/pm/state'
import type { EditorState } from '@tiptap/pm/state'
import { isReplacingDocument } from '@/editor/richtext/nodes/shared/documentReplacement'

/** coveredAnswerNode finds the answer node a range swallows whole, if there is one. */
function coveredAnswerNode(
  state: EditorState,
  nodeNames: string[],
  from: number,
  to: number,
): { pos: number; node: ProseMirrorNode } | null {
  let covered: { pos: number; node: ProseMirrorNode } | null = null
  state.doc.descendants((node, pos) => {
    if (!nodeNames.includes(node.type.name)) {
      return true
    }
    if (from <= pos && to >= pos + node.nodeSize) {
      covered = { pos, node }
    }
    return false
  })
  return covered
}

/** countAnswerNodes answers how many of the nodes named a document holds. */
function countAnswerNodes(doc: ProseMirrorNode, nodeNames: string[]): number {
  let count = 0
  doc.descendants((node) => {
    if (nodeNames.includes(node.type.name)) {
      count += 1
      return false
    }
    return true
  })
  return count
}

/**
 * keepsAnswerNode refuses any transaction that would remove the answer node from the document.
 *
 * The frame around a writing area - its border, its toolbar - is the node view's own DOM, so it lives exactly as long as
 * the node does. That makes "the frame must not be deletable" a statement about the document rather than about the
 * keys: as long as the node is there, the furniture is there. Handling Backspace alone would cover one of the ways a
 * node disappears - a drag out, a cut, a paste over it and a select-all delete all reach the same place by other roads.
 *
 * The check is deliberately narrow: it only rejects an edit that removes the last answer node from a document that had
 * one. Replacing the whole document - switching to another question - passes, because the new document has its own
 * answer node.
 */
export function keepsAnswerNode(nodeNames: string[]) {
  return Extension.create({
    name: 'keepsAnswerNode',

    addProseMirrorPlugins() {
      return [
        new Plugin({
          // Typing over a select-all is a replacement of the whole document: left to ProseMirror it takes the answer node
          // with it, and the frame and bar go too. The press is honoured on the content instead - the typed character
          // becomes the answer - which is what the writer asked for, minus the deletion they did not.
          props: {
            handleTextInput: (view, from, to, text) => {
              const covered = coveredAnswerNode(view.state, nodeNames, from, to)
              if (!covered) {
                return false
              }
              const { pos, node } = covered as { pos: number; node: ProseMirrorNode }
              const paragraph = view.state.schema.nodes.paragraph.create(
                null,
                view.state.schema.text(text),
              )
              const tr = view.state.tr.replaceWith(pos + 1, pos + node.nodeSize - 1, paragraph)
              const caret = Math.min(pos + 2 + text.length, tr.doc.content.size - 1)
              tr.setSelection(TextSelection.create(tr.doc, caret))
              view.dispatch(tr.scrollIntoView())
              return true
            },
          },

          filterTransaction: (transaction, state) => {
            if (!transaction.docChanged) {
              return true
            }
            // A document that arrives whole - another question opened, a reset - is not an edit of this one: its answer
            // node may be a different kind, or none at all. The replacement is announced by the code that opens it,
            // because its transaction looks exactly like typing over a select-all, and that must be refused.
            if (isReplacingDocument()) {
              return true
            }
            const before = countAnswerNodes(state.doc, nodeNames)
            const after = countAnswerNodes(transaction.doc, nodeNames)
            // A document that never had the node is not being protected: the empty state of a fresh editor is legal.
            if (before === 0) {
              return true
            }
            // Removing it takes the frame and the bar with it; a second one arrives when a copied answer is pasted
            // back, and the document would then show two bars for one answer.
            if (after !== before) {
              return false
            }
            // The answer is the document. A caret that ends up between blocks - the gap a press under the last line
            // used to produce - lets typing add a sibling paragraph outside the frame, which then scrolls and selects
            // on its own. Blocks may not appear beside it; blocks inside it are content and are free to grow.
            return transaction.doc.childCount <= state.doc.childCount
          },
        }),
      ]
    },
  })
}

/**
 * selectsNothingOnEmpty blocks the select-all shortcut while the document holds no text.
 *
 * Select-all replaces the caret with a selection, and a selection paints nothing where a caret would: the empty block
 * loses its placeholder mark with it, so the answer turns into a blank box that still accepts typing. There is nothing
 * to select in the first place, so the press is simply dropped.
 */
export function selectsNothingOnEmpty() {
  return ({ editor }: { editor: Editor }) => editor.state.doc.textContent.trim().length === 0
}

/**
 * keepsAnswerBoundary builds the key handlers that refuse to delete the answer node itself.
 *
 * Two presses would remove the frame and with it the writing area: Backspace with the caret at the very first position
 * inside the answer, and either delete key while a selection spans the whole node - which is what selecting all of a
 * one node document produces. The first is simply stopped; the second clears the content in place, because deleting the
 * text is what the writer asked for even though the frame has to stay.
 */
export function keepsAnswerBoundary(nodeNames: string[]) {
  return ({ editor }: { editor: Editor }) => {
    const { state } = editor
    const { selection } = state

    if (!selection.empty) {
      let covered: { pos: number; node: ProseMirrorNode } | null = null
      state.doc.descendants((node, pos) => {
        if (!nodeNames.includes(node.type.name)) {
          return true
        }
        if (selection.from <= pos && selection.to >= pos + node.nodeSize) {
          covered = { pos, node }
        }
        return false
      })
      if (!covered) {
        return false
      }

      const { pos, node } = covered as { pos: number; node: ProseMirrorNode }
      const paragraph = state.schema.nodes.paragraph.create()
      const tr = state.tr.replaceWith(pos + 1, pos + node.nodeSize - 1, paragraph)
      // The caret goes into the empty block it just produced: left where the select-all put it, it would sit outside
      // the node and the answer would look like a box nothing can be typed into.
      const caret = Math.min(pos + 2, tr.doc.content.size - 1)
      tr.setSelection(TextSelection.create(tr.doc, caret))
      editor.view.dispatch(tr)
      return true
    }

    const { $from } = selection
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      if (!nodeNames.includes($from.node(depth).type.name)) {
        continue
      }
      // The first position a caret can occupy inside the node is not the content boundary: the content is blocks, so
      // the caret sits one level further in than start(depth), once per level between the node and the caret.
      const firstCaret = $from.start(depth) + ($from.depth - depth)
      if ($from.pos !== firstCaret) {
        return false
      }
      // At that position there is nothing left to delete, so the press is normally swallowed. A heading is the
      // exception: the reader who typed "##" expects Backspace to give them a paragraph back, and swallowing it left
      // the block stuck as a heading.
      if ($from.parent.type.name !== 'paragraph') {
        editor.chain().setParagraph().run()
      }
      return true
    }
    return false
  }
}

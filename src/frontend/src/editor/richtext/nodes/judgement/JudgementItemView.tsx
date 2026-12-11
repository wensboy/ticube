import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { ChoiceOptionRow } from '@/editor/richtext/nodes/shared/ChoiceOptionRow'
import { useText } from '@/locales'

/**
 * JudgementItemView draws one answer of a judgement question.
 *
 * A judgement is a single choice with two fixed options, so it behaves like the single choice family: marking an answer
 * clears the other in the same transaction, and the mark is a circle. The option's own text is content - the document
 * says what the reader sees, and the business layer keeps whether it is the correct one.
 */
export function JudgementItemView({ node, editor, getPos }: NodeViewProps) {
  const text = useText()
  const position = getPos()

  const select = () => {
    if (typeof position !== 'number') {
      return
    }
    const { tr } = editor.state
    editor.state.doc.descendants((child, childPos) => {
      if (child.type.name !== 'judgementItem') {
        return true
      }
      tr.setNodeMarkup(childPos, undefined, { ...child.attrs, selected: childPos === position })
      return false
    })
    editor.view.dispatch(tr)
  }

  return (
    <NodeViewWrapper>
      <ChoiceOptionRow
        label={String(node.attrs.label ?? '')}
        selected={Boolean(node.attrs.selected)}
        verdict={(node.attrs.verdict as 'correct' | 'wrong' | 'missing' | null) ?? null}
        selectLabel={text.editor.selectOption}
        onSelect={select}
        // The whole line is the answer: its text is a word, not prose to be edited or annotated.
        hitArea="row"
      >
        <NodeViewContent className="min-w-0 [&_p]:my-0" />
      </ChoiceOptionRow>
    </NodeViewWrapper>
  )
}

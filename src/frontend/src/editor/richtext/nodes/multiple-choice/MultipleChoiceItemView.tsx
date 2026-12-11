import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { ChoiceOptionRow } from '@/editor/richtext/nodes/shared/ChoiceOptionRow'
import { useText } from '@/locales'

/**
 * MultipleChoiceItemView draws one option of a multiple choice question.
 *
 * The press only touches the option it was made on: several answers are the normal case here, so nothing else may be
 * cleared.
 */
export function MultipleChoiceItemView({ node, updateAttributes }: NodeViewProps) {
  const text = useText()

  return (
    <NodeViewWrapper>
      <ChoiceOptionRow
        label={String(node.attrs.label ?? '')}
        selected={Boolean(node.attrs.selected)}
        verdict={(node.attrs.verdict as 'correct' | 'wrong' | 'missing' | null) ?? null}
        selectLabel={text.editor.selectOption}
        shape="square"
        onSelect={() => updateAttributes({ selected: !node.attrs.selected })}
      >
        <NodeViewContent className="min-w-0 [&_p]:my-0" />
      </ChoiceOptionRow>
    </NodeViewWrapper>
  )
}

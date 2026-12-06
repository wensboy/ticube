import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'

/**
 * DescriptiveAnswerView is the writing area of an open question - short answer, calculation, a longer explanation.
 *
 * It adds nothing of its own: no frame, no heading, no toolbar. The only thing the area contributes is a bounded
 * height that scrolls, so a long derivation cannot push the panels below it out of the window. Everything else -
 * marks, inserted blocks, structure - comes from the document itself.
 */
export function DescriptiveAnswerView(_props: NodeViewProps) {
  return (
    <NodeViewWrapper className="my-1 max-h-72 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <NodeViewContent className="min-h-24" />
    </NodeViewWrapper>
  )
}

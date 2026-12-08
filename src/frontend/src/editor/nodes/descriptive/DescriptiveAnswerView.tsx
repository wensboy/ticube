import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'

/**
 * DescriptiveAnswerView is the writing area of an open question - short answer, calculation, a longer explanation.
 *
 * It is content and nothing else. The toolbar that writes into it belongs to the panel above: a control that lives
 * inside the editing surface is copied with the text, scrolls with it, and stacks against the selection menu. Outside
 * it, the control is simply a row of the panel - fixed, uncopyable, and above the text by construction.
 *
 * The area also owns no scroll box. It grows with the answer; the panel scrolls.
 */
export function DescriptiveAnswerView(_props: NodeViewProps) {
  return (
    <NodeViewWrapper className="my-0.5 flex flex-col">
      <NodeViewContent className="min-h-24 px-2 py-1 text-sm caret-foreground outline-none" />
    </NodeViewWrapper>
  )
}

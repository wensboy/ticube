import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'

/**
 * ProgramAnswerView is the writing area of a programming question.
 *
 * Like the open answer it is only a bounded, scrolling box - the answer is a code block, and the code block already
 * brings the monospace face and the background. Nothing is dressed up here: adding a frame or a language picker would
 * be a second way to describe what the document already says.
 */
export function ProgramAnswerView(_props: NodeViewProps) {
  return (
    <NodeViewWrapper className="my-1 max-h-72 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <NodeViewContent className="min-h-24" />
    </NodeViewWrapper>
  )
}

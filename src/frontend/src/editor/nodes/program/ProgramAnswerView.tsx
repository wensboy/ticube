import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'

/**
 * ProgramAnswerView is the writing area of a programming question.
 *
 * Like the open answer it carries no scroll box: the code block is the content, the panel scrolls, and the area grows
 * with the code. A box that scrolled inside the panel would put the caret in a second scroll region the moment the code
 * grew past its cap, which is what made writing in it feel like the page was moving instead of the code.
 */
export function ProgramAnswerView(_props: NodeViewProps) {
  return (
    <NodeViewWrapper className="my-1 flex flex-col">
      <NodeViewContent className="min-h-24 px-2 py-1 font-mono text-xs caret-foreground outline-none" />
    </NodeViewWrapper>
  )
}

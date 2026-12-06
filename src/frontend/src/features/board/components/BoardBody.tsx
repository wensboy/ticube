import type { JSONContent } from '@tiptap/react'
import type { ReactNode } from 'react'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { RichTextEditor } from '@/editor'
import type { PanelState, QuestionDocs } from '@/features/board/models/board'
import type { BoardQuestion } from '@/features/board/models/question'
import { useText } from '@/locales'

// PanelBlock frames one of the three question blocks: a label that stays put, and the text under it that scrolls on
// its own. Every block shares the same shape so the split reads as one surface.
function PanelBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-dashed">
      <p className="shrink-0 px-3 pt-2 text-xs text-muted-foreground">{title}</p>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
    </div>
  )
}

// BoardBody lays the question out as the three blocks it comes in: reference material on the left, the stem above
// the options on the right. The splits are draggable; a pane dragged under a fifth of the space snaps shut, which is
// the same as turning it off in the footer. Nothing here swaps places - only the sizes move.
export function BoardBody({
  panels,
  question,
  docs,
  onDocChange,
}: {
  panels: PanelState
  question: BoardQuestion
  /** docs are the three rich text parts; the board owns them, the editors write into them. */
  docs: Required<QuestionDocs>
  onDocChange: (key: keyof QuestionDocs) => (doc: JSONContent) => void
}) {
  const text = useText()
  const messages = text.board

  // Panel furniture is supplied here, so every editor strips its own frame.
  const frameClass = 'border-0 bg-transparent px-0 py-0'

  // 题参考 is the widest of the four areas - notes, marks and quotes - so it takes the reference preset.
  const preceding = (
    <PanelBlock title={messages.panels.preceding}>
      <RichTextEditor
        preset="reference"
        value={docs.preceding}
        onChange={onDocChange('preceding')}
        ariaLabel={messages.panels.preceding}
        contentClassName={frameClass}
      />
    </PanelBlock>
  )

  // 题干 marks up its own phrasing, so the bubble menu is enough and block insertion stays off.
  const questionBlock = (
    <PanelBlock title={messages.panels.question}>
      <RichTextEditor
        preset="stem"
        value={docs.prompt}
        onChange={onDocChange('prompt')}
        ariaLabel={messages.panels.question}
        contentClassName={frameClass}
      />
    </PanelBlock>
  )

  // 下文 is the answer area, whatever the answer looks like: options, a judgement pair, an essay or a program. The
  // response preset carries every one of those nodes, which is why it is the only surface with the slash menu on here.
  const following = (
    <PanelBlock title={messages.panels.following}>
      <RichTextEditor
        preset="response"
        value={docs.following}
        onChange={onDocChange('following')}
        ariaLabel={messages.panels.following}
        contentClassName={frameClass}
      />
    </PanelBlock>
  )

  // The right column is fixed furniture, but it is only meaningful while one of its halves is open; with both closed
  // it collapses to nothing and the left block takes the whole width.
  const rightColumn =
    panels.up || panels.bottom ? (
      <ResizablePanelGroup orientation="vertical" className="h-full">
        {panels.up ? (
          <ResizablePanel
            id="question"
            defaultSize="50"
            minSize="20"
            collapsible
            collapsedSize={0}
            className="pb-2"
          >
            {questionBlock}
          </ResizablePanel>
        ) : null}
        {panels.up && panels.bottom ? <ResizableHandle /> : null}
        {panels.bottom ? (
          <ResizablePanel
            id="following"
            defaultSize="50"
            minSize="20"
            collapsible
            collapsedSize={0}
            className="pt-2"
          >
            {following}
          </ResizablePanel>
        ) : null}
      </ResizablePanelGroup>
    ) : null

  if (!panels.left && !rightColumn) {
    return <div className="h-full min-h-0" />
  }

  return (
    <ResizablePanelGroup orientation="horizontal" className="h-full min-h-0">
      {panels.left ? (
        <ResizablePanel
          id="preceding"
          defaultSize={rightColumn ? '50' : '100'}
          minSize="20"
          collapsible
          collapsedSize={0}
          className="py-2 pr-2 pl-2"
        >
          {preceding}
        </ResizablePanel>
      ) : null}
      {panels.left && rightColumn ? <ResizableHandle /> : null}
      {rightColumn ? (
        <ResizablePanel
          id="right"
          defaultSize={panels.left ? '50' : '100'}
          minSize="20"
          collapsible
          collapsedSize={0}
          className="py-2 pr-2 pl-2"
        >
          {rightColumn}
        </ResizablePanel>
      ) : null}
    </ResizablePanelGroup>
  )
}

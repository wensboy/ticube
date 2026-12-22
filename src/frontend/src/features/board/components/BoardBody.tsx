import type { Editor, JSONContent } from '@tiptap/react'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ContainerSheet,
  ContainerSheetBody,
  ContainerSheetContent,
} from '@/components/container-sheet'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AnswerToolbar, I18nSwitcher, RichTextEditor } from '@/editor/richtext'
import { remarkContentDoc, remarkNodeOf, withRemark, withoutRemark } from '@/features/board/libs/remark'
import type { PanelState, QuestionDocs } from '@/features/board/models/board'
import type { BoardQuestion } from '@/features/board/models/question'
import { useText } from '@/locales'

// PanelBlock frames one of the three question blocks: a label that stays put, an optional row of controls, and the
// text under them that scrolls on its own. Every block shares the same shape so the split reads as one surface.
//
// Controls live in this header rather than inside the document for a reason: anything inside the editing surface is
// copied with the text, scrolls with it, and competes with the selection menu for the same strip of pixels.
function PanelBlock({
  title,
  actions,
  header,
  bodyClassName,
  onBodyElement,
  children,
}: {
  title: string
  /** actions sit at the right edge of the title row, from the right edge leftwards. */
  actions?: ReactNode
  /** header is the optional row of controls under the label: outside the scroll area, outside the document. */
  header?: ReactNode
  /** bodyClassName replaces the body's own scroll box, for a child that fills and scrolls itself. */
  bodyClassName?: string
  /** onBodyElement reports the body element, for a drawer that anchors to it. */
  onBodyElement?: (element: HTMLDivElement | null) => void
  children: ReactNode
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* One header strip per panel: the label, and whatever controls belong to this block. The outer edges come from
          the shell - the sidebar edge on the left, the page header above and the footer below - so the panels carry
          only their internal dividers; an outer border here would double those lines. */}
      <div className="shrink-0 border-b border-border">
        <div className="flex h-8 items-center justify-between gap-2 px-3">
          <p className="min-w-0 truncate text-xs text-muted-foreground">{title}</p>
          {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
        </div>
        {header}
      </div>
      <div
        ref={onBodyElement}
        className={
          bodyClassName ??
          'min-h-0 flex-1 overflow-y-auto p-3 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        }
      >
        {children}
      </div>
    </div>
  )
}

/**
 * BoardEmpty is the board before a source is chosen.
 *
 * The three blocks are drawn as they will be, each saying that a source has to be picked first: a blank surface reads
 * as a broken board, while an empty one that names the next step reads as the start.
 */
export function BoardEmpty({ panels }: { panels: PanelState }) {
  const messages = useText().board
  // The hint is an empty state rather than a line of body text: each block keeps its frame so the board still reads as
  // three panels, and the sentence sits in the middle of the space it is waiting to fill.
  const emptyBodyClassName = 'flex min-h-0 flex-1'
  const hint = (
    <Empty className="min-h-0 flex-1">
      <EmptyHeader>
        <EmptyDescription>{messages.selectSource}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )

  const rightColumn = (
    <ResizablePanelGroup orientation="vertical" className="h-full min-h-0">
      <ResizablePanel id="question" defaultSize="50" minSize="20">
        <PanelBlock title={messages.panels.question} bodyClassName={emptyBodyClassName}>
          {hint}
        </PanelBlock>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel id="following" defaultSize="50" minSize="20">
        <PanelBlock title={messages.panels.following} bodyClassName={emptyBodyClassName}>
          {hint}
        </PanelBlock>
      </ResizablePanel>
    </ResizablePanelGroup>
  )

  return (
    <ResizablePanelGroup orientation="horizontal" className="h-full min-h-0 overflow-hidden">
      {panels.left ? (
        <ResizablePanel id="preceding" defaultSize="50" minSize="20">
          <PanelBlock title={messages.panels.preceding} bodyClassName={emptyBodyClassName}>
            {hint}
          </PanelBlock>
        </ResizablePanel>
      ) : null}
      {panels.left ? <ResizableHandle /> : null}
      <ResizablePanel id="right" defaultSize={panels.left ? '50' : '100'} minSize="20">
        {rightColumn}
      </ResizablePanel>
    </ResizablePanelGroup>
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
  showAnswer,
  answerDoc,
}: {
  panels: PanelState
  question: BoardQuestion
  /** docs are the three rich text parts; the board owns them, the editors write into them. */
  docs: Required<QuestionDocs>
  onDocChange: (key: keyof QuestionDocs) => (doc: JSONContent) => void
  /** showAnswer opens the answer panel beside the reference material, splitting that column in two. */
  showAnswer?: boolean
  /** answerDoc is the answer the question supplies, rendered by the same editor as everything else. */
  answerDoc?: JSONContent
}) {
  const text = useText()
  const messages = text.board

  // Panel furniture is supplied here, so every editor strips its own frame.
  const frameClass = 'border-0 bg-transparent px-0 py-0'

  // The following editor is needed by the header above it, which is the whole point of moving the controls out: the
  // panel owns them, so it holds the instance.
  const [followingEditor, setFollowingEditor] = useState<Editor | null>(null)
  // The remark is a drawer of the following block, not a panel of its own: it takes the space it needs at the top of
  // that block while it is open, and gives it back when it closes.
  const [sheetHost, setSheetHost] = useState<HTMLDivElement | null>(null)
  const [remarkOpen, setRemarkOpen] = useState(false)
  // The remark node travels inside the following document; the answer editor only sees the rest of it and the drawer
  // renders the node's content on its own when the trigger opens it.
  const remarkNode = useMemo(() => remarkNodeOf(docs.following), [docs.following])
  const followingDoc = useMemo(() => withoutRemark(docs.following), [docs.following])
  const remarkDoc = useMemo(() => remarkContentDoc(remarkNode), [remarkNode])
  // Only a written answer has text controls; options and the judgement pair do not.
  const written = followingDoc.content?.[0]?.type === 'descriptiveInput'

  // 题参考 is the widest of the four areas - notes, marks and quotes - so it takes the reference preset.
  const preceding = (
    <PanelBlock title={messages.panels.preceding} actions={<I18nSwitcher scope="preceding" />}>
      <RichTextEditor
        preset="reference"
        i18nScope="preceding"
        value={docs.preceding}
        onChange={onDocChange('preceding')}
        ariaLabel={messages.panels.preceding}
        contentClassName={frameClass}
      />
    </PanelBlock>
  )

  // The answer is read, not written: the editor is not editable, but its selection menu still mounts so a phrase can
  // be marked while the answer is compared with the working.
  const answer = answerDoc ? (
    <PanelBlock title={messages.panels.answer} actions={<I18nSwitcher scope="answer" />}>
      <RichTextEditor
        preset="answer"
        i18nScope="answer"
        value={answerDoc}
        editable={false}
        annotatable
        ariaLabel={messages.panels.answer}
        contentClassName={frameClass}
      />
    </PanelBlock>
  ) : null

  // Opening the answer splits the reference column evenly: the two are read together, so neither may take the space
  // of the other.
  const leftColumn =
    showAnswer && answer ? (
      <ResizablePanelGroup orientation="vertical" className="h-full min-h-0">
        <ResizablePanel id="preceding" defaultSize="50" minSize="20">
          {preceding}
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel id="answer" defaultSize="50" minSize="20">
          {answer}
        </ResizablePanel>
      </ResizablePanelGroup>
    ) : (
      preceding
    )

  // 题干 marks up its own phrasing, so the bubble menu is enough and block insertion stays off.
  const questionBlock = (
    <PanelBlock title={messages.panels.question} actions={<I18nSwitcher scope="question" />}>
      <RichTextEditor
        preset="stem"
        i18nScope="question"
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
    <PanelBlock
      title={messages.panels.following}
      actions={
        <>
          <I18nSwitcher scope="following" />
          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={messages.remark}
                aria-expanded={remarkOpen}
                onClick={() => setRemarkOpen((current) => !current)}
              />
            }
          >
            {remarkOpen ? <ChevronUpIcon /> : <ChevronDownIcon />}
          </TooltipTrigger>
          <TooltipContent side="top">{messages.remark}</TooltipContent>
        </Tooltip>
        </>
      }
      // The body is the same two parts for every answer kind: a toolbar, then the edit area. Options have no toolbar -
      // they are already the answer - so only the written kinds draw one.
      bodyClassName="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      onBodyElement={setSheetHost}
    >
      {/* The drawer is anchored to this block: it opens over the top of the answer instead of beside it, so the note
          and the writing never compete for the same space. Its body is an editor so the remark node's formulas,
          translations and annotations render exactly as the document wrote them. */}
      <ContainerSheet open={remarkOpen} onOpenChange={setRemarkOpen}>
        <ContainerSheetContent container={sheetHost} side="top" className="p-0">
          <ContainerSheetBody className="px-3 py-2">
            {remarkDoc ? (
              <RichTextEditor
                preset="remark"
                i18nScope="following"
                value={remarkDoc}
                editable={false}
                annotatable
                ariaLabel={messages.remark}
                className="gap-0"
                contentClassName="border-0 bg-transparent px-0 py-0 [&_.tiptap]:min-h-0"
                onChange={(doc) =>
                  onDocChange('following')(
                    withRemark(docs.following, {
                      ...(remarkNode ?? { type: 'remark' }),
                      content: doc.content ?? [],
                    }),
                  )
                }
              />
            ) : (
              <p className="text-sm text-muted-foreground">{messages.remarkEmpty}</p>
            )}
          </ContainerSheetBody>
        </ContainerSheetContent>
      </ContainerSheet>

      {/* The bar is outside the document, which is what keeps it out of a select-all: no transaction can reach it. */}
      {written && followingEditor ? <AnswerToolbar editor={followingEditor} /> : null}

      <div
        className={
          written
            ? 'min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : // Options keep a gap from the frame: rows that touch the border read as a table, not as choices.
              'min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        }
      >
        <RichTextEditor
          preset="response"
          i18nScope="following"
          value={followingDoc}
          onChange={(doc) => onDocChange('following')(withRemark(doc, remarkNode))}
          ariaLabel={messages.panels.following}
          className="min-h-full"
          contentClassName="min-h-full border-0 bg-transparent px-0 py-0 [&_.tiptap]:min-h-full"
          onReady={setFollowingEditor}
        />
      </div>
    </PanelBlock>
  )

  // The right column is fixed furniture, but it is only meaningful while one of its halves is open; with both closed
  // it collapses to nothing and the left block takes the whole width.
  const rightColumn =
    panels.up || panels.bottom ? (
      <ResizablePanelGroup orientation="vertical" className="h-full min-h-0">
        {panels.up ? (
          <ResizablePanel
            id="question"
            defaultSize="50"
            minSize="20"
            collapsible
            collapsedSize={0}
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
    <ResizablePanelGroup orientation="horizontal" className="h-full min-h-0 overflow-hidden">
      {panels.left ? (
        <ResizablePanel
          id="preceding"
          defaultSize={rightColumn ? '50' : '100'}
          minSize="20"
          collapsible
          collapsedSize={0}
        >
          {leftColumn}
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
        >
          {rightColumn}
        </ResizablePanel>
      ) : null}
    </ResizablePanelGroup>
  )
}

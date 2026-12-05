import { useVirtualizer } from '@tanstack/react-virtual'
import { ChevronDownIcon, ChevronUpIcon, FileTextIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { QuestionBank, QuestionChunk, QuestionSource } from '@/features/question-bank/models/bank'
import { useText } from '@/locales'

// chunkRowHeight is fixed so the virtual list can place rows without measuring, and chunkViewportHeight is the box
// a source expands into: about six rows, which keeps an open source from pushing the rest of the panel away.
const chunkRowHeight = 28
const chunkViewportHeight = 176

// ChunkList renders the parsed blocks of one source. Only the rows inside the viewport exist in the DOM, so a
// source with hundreds of chunks costs the same as one with ten.
function ChunkList({ chunks }: { chunks: QuestionChunk[] }) {
  const text = useText()
  const messages = text.questionBank
  const parentRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: chunks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => chunkRowHeight,
    overscan: 6,
  })

  return (
    <div className="pb-2">
      <div className="flex items-center gap-2 border-y bg-muted/40 px-3 py-1 text-xs text-muted-foreground">
        <span className="min-w-0 flex-1">{messages.chunkIdColumn}</span>
        <span className="min-w-0 flex-[2]">{messages.chunkQuestionColumn}</span>
      </div>
      <div
        ref={parentRef}
        className="overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ height: chunkViewportHeight }}
      >
        <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((row) => {
            const chunk = chunks[row.index]
            return (
              <div
                key={chunk.id}
                className="absolute inset-x-0 flex items-center gap-2 px-3"
                style={{ height: row.size, transform: `translateY(${row.start}px)` }}
              >
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                  {chunk.id}
                </span>
                <Tooltip>
                  <TooltipTrigger
                    render={<span className="min-w-0 flex-[2] truncate text-xs" />}
                  >
                    {chunk.question}
                  </TooltipTrigger>
                  <TooltipContent>{chunk.question}</TooltipContent>
                </Tooltip>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// SourceItem is one collapsible source: name, type and count on the header line, the description in full under it,
// and the parsed chunks behind the chevron.
function SourceItem({ source }: { source: QuestionSource }) {
  const text = useText()
  const messages = text.questionBank
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="flex items-start gap-2 px-3 py-2">
        <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{source.name}</span>
            <Badge variant="outline" className="shrink-0 font-mono text-xs">
              {source.titype}
            </Badge>
            <Badge variant="secondary" className="shrink-0 tabular-nums">
              {source.count}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">{source.description}</p>
        </div>
        <CollapsibleTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={open ? messages.sourceCollapse : messages.sourceExpand}
            />
          }
        >
          {open ? <ChevronUpIcon /> : <ChevronDownIcon />}
        </CollapsibleTrigger>
      </div>
      {/* A closed source mounts nothing: the virtual list and its scroll element only exist while the panel is
          open, so a shelf of forty sources costs no more than the rows in view. */}
      <CollapsibleContent keepMounted={false}>
        <ChunkList chunks={source.chunks} />
      </CollapsibleContent>
    </Collapsible>
  )
}

// QuestionBankSources lists the origins the parser recognised for one bank. A bank whose files parsed into nothing
// keeps its empty line rather than a blank panel.
export function QuestionBankSources({ bank }: { bank: QuestionBank }) {
  const text = useText()
  const messages = text.questionBank

  if (bank.sources.length === 0) {
    return <p className="p-3 text-sm text-muted-foreground">{messages.sourcesEmpty}</p>
  }

  return (
    <div className="divide-y">
      {bank.sources.map((source) => (
        <SourceItem key={source.key} source={source} />
      ))}
    </div>
  )
}

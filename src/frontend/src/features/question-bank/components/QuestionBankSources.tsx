import {
  ArrowDownNarrowWideIcon,
  CheckIcon,
  ArrowDownWideNarrowIcon,
  BookmarkIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CircleCheckIcon,
  CircleXIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  FlagIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { QuestionBank, QuestionChunk, QuestionSource } from '@/features/question-bank/models/bank'
import { cn } from '@/lib/utils'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'
import { questionBankService } from '@/services/biz/questionbank'
import { useText } from '@/locales'

/** ChunkMarks is the two marks a question carries, as edited by the table. */
type ChunkMarks = { collected: boolean; marked: boolean }

/** ColumnKey names a column of the chunk table. */
type ColumnKey =
  | 'id'
  | 'question'
  | 'lastPracticed'
  | 'practiceCount'
  | 'collected'
  | 'marked'
  | 'action'

/** SortKey names a column that sorts. */
type SortKey = 'id' | 'lastPracticed' | 'practiceCount'

type SortState = { key: SortKey; direction: 'none' | 'asc' | 'desc' }

/** nextSort advances one column through its three states; picking another column starts that one over. */
function nextSort(current: SortState, key: SortKey): SortState {
  if (current.key !== key) {
    return { key, direction: 'asc' }
  }
  return { key, direction: sortCycle[current.direction] }
}

/** practisedAtLabel prints the timestamp the table shows, or the dash that means it was never answered. */
function practisedAtLabel(value: string | null): string {
  if (!value) {
    return '-'
  }
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

const sortCycle = { none: 'asc', asc: 'desc', desc: 'none' } as const
const filterCycle = { all: 'true', true: 'false', false: 'all' } as const

const hideableColumns: ColumnKey[] = [
  'question',
  'lastPracticed',
  'practiceCount',
  'collected',
  'marked',
  'action',
]

/**
 * chunkTableStyles caps the height of the table's own container and turns it into the scrolling box.
 *
 * The shadcn table already wraps the <table> in a div with overflow-x, and per spec an overflow-x box computes
 * overflow-y to auto as well - so that div is already the scroll container a sticky header resolves against. Sticking
 * the header to an outer div instead is what made it scroll away: the header would resolve to the inner container,
 * which never scrolls. Capping the inner one is the fix.
 */
const chunkTableStyles = [
  // The scroll box is capped in both directions: the height keeps a long source from pushing the panel, and the width
  // keeps the columns inside the panel. Without the width the table would push the panel wider than the window, and
  // the columns at the far edge would be cut off instead of scrolled to.
  'w-full min-w-0 max-w-full',
  '[&>[data-slot=table-container]]:max-h-72',
  '[&>[data-slot=table-container]]:w-full',
  '[&>[data-slot=table-container]]:max-w-full',
  '[&>[data-slot=table-container]]:overflow-auto',
  // The horizontal bar is the only way to reach the columns at the far edge, so it stays visible; the vertical one
  // stays hidden like every other scroll box in the panel.
  '[&>[data-slot=table-container]]:[&::-webkit-scrollbar:vertical]:hidden',
  '[&>[data-slot=table-container]]:[&::-webkit-scrollbar:horizontal]:h-1.5',
].join(' ')

/**
 * QuestionBankSources lists the origins the parser recognised for one bank. Each source stays a collapsible row - the
 * list is a shelf, not a table - and the table lives inside the row, over that source's questions.
 */
export function QuestionBankSources({ bank }: { bank: QuestionBank }) {
  const text = useText()
  const messages = text.questionBank

  // The marks live here rather than in the table: a collapsed source unmounts its table, and a mark made a moment ago
  // should survive closing the row it was made in.
  const [marks, setMarks] = useState<Record<string, ChunkMarks>>({})

  const toggleMark = async (sourceKey: string, chunk: QuestionChunk, field: keyof ChunkMarks) => {
    const key = `${sourceKey}:${chunk.id}`
    const current = marks[key] ?? { collected: chunk.collected, marked: chunk.marked }
    const next = !current[field]
    try {
      const updated =
        field === 'collected'
          ? await questionBankService.collectChunk({
              bankKey: bank.key,
              sourceKey,
              chunkId: chunk.id,
              on: next,
            })
          : await questionBankService.markChunk({
              bankKey: bank.key,
              sourceKey,
              chunkId: chunk.id,
              on: next,
            })
      setMarks((existing) => ({
        ...existing,
        [key]: { collected: updated.collected, marked: updated.marked },
      }))
    } catch {
      // A failed write leaves the row as it was instead of showing a mark the database did not keep.
    }
  }

  if (bank.sources.length === 0) {
    return <p className="p-3 text-sm text-muted-foreground">{messages.sourcesEmpty}</p>
  }

  return (
    <div className="w-full min-w-0 max-w-full divide-y">
      {bank.sources.map((source) => (
        <SourceItem
          key={source.key}
          source={source}
          marks={marks}
          onToggleMark={(chunk, field) => toggleMark(source.key, chunk, field)}
        />
      ))}
    </div>
  )
}

// SourceItem is one collapsible source: name, type and count on the header line, the description in full under it,
// and the questions behind the chevron.
function SourceItem({
  source,
  marks,
  onToggleMark,
}: {
  source: QuestionSource
  marks: Record<string, ChunkMarks>
  onToggleMark: (chunk: QuestionChunk, field: keyof ChunkMarks) => void
}) {
  const text = useText()
  const messages = text.questionBank
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="w-full min-w-0 max-w-full">
      <div className="flex items-start gap-2 px-3 py-2">
        <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{source.name}</span>
            <Badge variant="outline" className="shrink-0 font-mono text-xs">
              {source.questionType}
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
      {/* A closed source mounts nothing: the table, its scroll box and its footer only exist while the row is open. */}
      <CollapsibleContent keepMounted={false}>
        <ChunkTable source={source} marks={marks} onToggleMark={onToggleMark} />
      </CollapsibleContent>
    </Collapsible>
  )
}

/**
 * ChunkTable is the question table of one source: id, question, and the two marks, with the sorting and the filtering
 * on the headers, an action menu per row, and a footer holding the id search and the column control.
 */
function ChunkTable({
  source,
  marks,
  onToggleMark,
}: {
  source: QuestionSource
  marks: Record<string, ChunkMarks>
  onToggleMark: (chunk: QuestionChunk, field: keyof ChunkMarks) => void
}) {
  const text = useText()
  const messages = text.questionBank

  const [sort, setSort] = useState<SortState>({ key: 'id', direction: 'none' })
  const [collectedFilter, setCollectedFilter] = useState<'all' | 'true' | 'false'>('all')
  const [markedFilter, setMarkedFilter] = useState<'all' | 'true' | 'false'>('all')
  const [hidden, setHidden] = useState<ColumnKey[]>([])
  const [selectedId, setSelectedId] = useState('')

  const rowRefs = useRef(new Map<string, HTMLTableRowElement>())

  const rows = useMemo(
    () =>
      source.chunks.map((chunk) => ({
        chunk,
        id: chunk.id,
        question: chunk.question,
        lastPracticed: chunk.lastPracticed,
        practiceCount: chunk.practiceCount,
        ...(marks[`${source.key}:${chunk.id}`] ?? {
          collected: chunk.collected,
          marked: chunk.marked,
        }),
      })),
    [source, marks],
  )

  const filtered = rows
    .filter((row) => (collectedFilter === 'all' ? true : String(row.collected) === collectedFilter))
    .filter((row) => (markedFilter === 'all' ? true : String(row.marked) === markedFilter))

  const compare = (left: (typeof rows)[number], right: (typeof rows)[number]) => {
    if (sort.key === 'id') {
      return left.id.localeCompare(right.id)
    }
    if (sort.key === 'practiceCount') {
      return left.practiceCount - right.practiceCount
    }
    // Never answered sorts before any date, which is what the dash reads as.
    return (left.lastPracticed ?? '').localeCompare(right.lastPracticed ?? '')
  }

  const ordered =
    sort.direction === 'none'
      ? filtered
      : [...filtered].sort((left, right) =>
          sort.direction === 'asc' ? compare(left, right) : compare(right, left),
        )

  const columns = (
    [
      'id',
      'question',
      'lastPracticed',
      'practiceCount',
      'collected',
      'marked',
      'action',
    ] as ColumnKey[]
  ).filter(
    (column) => column === 'id' || !hidden.includes(column),
  )

  // Bringing the chosen row into view, centred when the list is long enough to have room above and below it.
  useEffect(() => {
    if (!selectedId) {
      return
    }
    rowRefs.current.get(selectedId)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [selectedId])

  return (
    <div className="w-full min-w-0 max-w-full pb-1">
      <div className={chunkTableStyles}>
        {/* min-w-max keeps the columns at their natural width: squeezing them to fit is what made the table narrower
            than its content and pushed the panel instead of scrolling it. */}
        <Table className="min-w-max">
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              {columns.map((column) => (
                <TableHead
                  key={column}
                  className={cn(
                    column === 'id' && 'w-24',
                    column === 'lastPracticed' && 'w-40',
                    column === 'practiceCount' && 'w-28 text-center',
                    column === 'collected' && 'w-24 text-center',
                    column === 'marked' && 'w-24 text-center',
                    column === 'action' && 'w-12',
                  )}
                >
                  {column === 'id' || column === 'lastPracticed' || column === 'practiceCount' ? (
                    <SortHeader
                      label={
                        column === 'id'
                          ? messages.columnId
                          : column === 'lastPracticed'
                            ? messages.columnLastPracticed
                            : messages.columnCountPracticed
                      }
                      state={sort.key === column ? sort.direction : 'none'}
                      onCycle={() => setSort((current) => nextSort(current, column))}
                    />
                  ) : null}
                  {column === 'question' ? messages.columnQuestion : null}
                  {column === 'collected' || column === 'marked' ? (
                    <FilterHeader
                      label={
                        column === 'collected' ? messages.columnCollected : messages.columnMarked
                      }
                      state={column === 'collected' ? collectedFilter : markedFilter}
                      onCycle={() =>
                        column === 'collected'
                          ? setCollectedFilter((current) => filterCycle[current])
                          : setMarkedFilter((current) => filterCycle[current])
                      }
                    />
                  ) : null}
                  {column === 'action' ? (
                    <span className="sr-only">{messages.columnAction}</span>
                  ) : null}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {ordered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-muted-foreground">
                  {messages.sourcesFilteredEmpty}
                </TableCell>
              </TableRow>
            ) : (
              ordered.map((row) => (
                <TableRow
                  key={row.id}
                  ref={(element) => {
                    if (element) {
                      rowRefs.current.set(row.id, element)
                    } else {
                      rowRefs.current.delete(row.id)
                    }
                  }}
                  data-selected={row.id === selectedId ? 'true' : undefined}
                  className="data-[selected=true]:bg-accent"
                >
                  {columns.includes('id') ? (
                    <TableCell className="font-mono text-xs">{row.id}</TableCell>
                  ) : null}
                  {columns.includes('question') ? (
                    <TableCell className="max-w-0">
                      <Tooltip>
                        <TooltipTrigger render={<span className="block w-full truncate text-sm" />}>
                          {row.question}
                        </TooltipTrigger>
                        <TooltipContent>{row.question}</TooltipContent>
                      </Tooltip>
                    </TableCell>
                  ) : null}
                  {columns.includes('lastPracticed') ? (
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {practisedAtLabel(row.lastPracticed)}
                    </TableCell>
                  ) : null}
                  {columns.includes('practiceCount') ? (
                    <TableCell className="text-center text-xs tabular-nums">
                      {row.practiceCount}
                    </TableCell>
                  ) : null}
                  {columns.includes('collected') ? (
                    <TableCell className="text-center">
                      <StatusMark on={row.collected} label={messages.columnCollected} />
                    </TableCell>
                  ) : null}
                  {columns.includes('marked') ? (
                    <TableCell className="text-center">
                      <StatusMark on={row.marked} label={messages.columnMarked} />
                    </TableCell>
                  ) : null}
                  {columns.includes('action') ? (
                    <TableCell className="text-right">
                      <RowActions
                        id={row.id}
                        collected={row.collected}
                        marked={row.marked}
                        onToggle={onToggleMark}
                      />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* The footer acts on the table as a whole: find a question by id, and choose which columns it prints. */}
      <footer className="flex items-center gap-2 px-3 py-1">
        {/* Halves: the field takes the whole left one, the column control sits at the far edge of the right one. */}
        <div className="w-1/2 min-w-0">
          {/* The items are the ids the table is currently showing - after the column filters - because picking an id
              is a promise that its row can be brought into view. An object item would also be printed as its JSON in
              the field, and the question text has no place in a control whose only job is to find a row. */}
          <Combobox
            items={ordered.map((row) => row.id)}
            value={selectedId || null}
            onValueChange={(next) => setSelectedId(typeof next === 'string' ? next : '')}
          >
            <ComboboxInput
              placeholder={messages.sourcesSearchId}
              aria-label={messages.sourcesSearchId}
              className="h-7 w-full"
            />
            <ComboboxContent side="top" className="max-h-[50svh]">
              <ComboboxEmpty>{messages.sourcesFilteredEmpty}</ComboboxEmpty>
              <ComboboxList className="max-h-[50svh]">
                {(id: string) => (
                  <ComboboxItem key={id} value={id}>
                    <span className="min-w-0 truncate font-mono text-xs">{id}</span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </div>
        <div className="flex w-1/2 justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className="shrink-0">
                  {messages.sourcesColumns}
                  <Badge variant="secondary" className="ml-1 tabular-nums">
                    {columns.length}
                  </Badge>
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuCheckboxItem checked disabled closeOnClick={false}>
                  {messages.columnId}
                </DropdownMenuCheckboxItem>
                {hideableColumns.map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column}
                    closeOnClick={false}
                    checked={!hidden.includes(column)}
                    onCheckedChange={() =>
                      setHidden((current) =>
                        current.includes(column)
                          ? current.filter((entry) => entry !== column)
                          : [...current, column],
                      )
                    }
                  >
                    {columnLabel(column, messages)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </footer>
    </div>
  )
}

function columnLabel(
  column: ColumnKey,
  messages: ReturnType<typeof useText>['questionBank'],
): string {
  if (column === 'question') {
    return messages.columnQuestion
  }
  if (column === 'lastPracticed') {
    return messages.columnLastPracticed
  }
  if (column === 'practiceCount') {
    return messages.columnCountPracticed
  }
  if (column === 'collected') {
    return messages.columnCollected
  }
  if (column === 'marked') {
    return messages.columnMarked
  }
  return messages.columnAction
}

// SortHeader walks the three states of the id column: no arrow for the shelf order, a narrowing arrow for ascending,
// a widening one for descending.
function SortHeader({
  label,
  state,
  onCycle,
}: {
  label: string
  state: 'none' | 'asc' | 'desc'
  onCycle: () => void
}) {
  return (
    <button type="button" className="inline-flex items-center gap-1" onClick={onCycle}>
      {label}
      {state === 'asc' ? <ArrowDownNarrowWideIcon className="size-3.5" /> : null}
      {state === 'desc' ? <ArrowDownWideNarrowIcon className="size-3.5" /> : null}
    </button>
  )
}

// FilterHeader walks the three states of a boolean column: both values, only the marked rows, only the unmarked ones.
function FilterHeader({
  label,
  state,
  onCycle,
}: {
  label: string
  state: 'all' | 'true' | 'false'
  onCycle: () => void
}) {
  return (
    <button type="button" className="flex w-full items-center justify-center gap-1" onClick={onCycle}>
      {label}
      {state === 'true' ? <CircleCheckIcon className="size-3.5" /> : null}
      {state === 'false' ? <CircleXIcon className="size-3.5" /> : null}
    </button>
  )
}

/**
 * RowActions is the per row menu.
 *
 * Its items do not close it. Toggling a mark or copying an id is something a reader does to several rows in a row, and
 * a menu that needs reopening for each one turns a two click job into a six click one; losing focus is the way out.
 */
function RowActions({
  id,
  collected,
  marked,
  onToggle,
}: {
  id: string
  collected: boolean
  marked: boolean
  onToggle: (chunk: QuestionChunk, field: keyof ChunkMarks) => void
}) {
  const text = useText()
  const messages = text.questionBank
  const { copied, copy } = useCopyToClipboard()

  // The detail rows carry the chunk they belong to; the menu works from the values it was given.
  const chunk = { id, question: '', collected, marked } as QuestionChunk

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={messages.columnAction} />}
      >
        <EllipsisVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem closeOnClick={false} onClick={() => void copy(id)}>
            {copied ? <CheckIcon /> : <CopyIcon />}
            {messages.actionCopyId}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem
            closeOnClick={false}
            checked={collected}
            onCheckedChange={() => onToggle(chunk, 'collected')}
          >
            <BookmarkIcon />
            {messages.actionCollect}
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            closeOnClick={false}
            checked={marked}
            onCheckedChange={() => onToggle(chunk, 'marked')}
          >
            <FlagIcon />
            {messages.actionMark}
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// StatusMark prints a boolean column as a mark rather than a word. The wrapper centres it: an svg is a replaced
// element, so a cell's text-align is not enough to place it in the middle of the column.
function StatusMark({ on, label }: { on: boolean; label: string }) {
  return (
    <span className="flex justify-center">
      {on ? (
        <CircleCheckIcon aria-label={label} className="size-4 text-primary" />
      ) : (
        <CircleXIcon aria-label={label} className="size-4 text-muted-foreground/60" />
      )}
    </span>
  )
}

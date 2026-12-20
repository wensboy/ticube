import {
  DownloadIcon,
  EllipsisVerticalIcon,
  RefreshCwIcon,
  SearchIcon,
  UploadIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { QuestionBankExportDialog } from '@/features/question-bank/components/QuestionBankExportDialog'
import { QuestionBankImportDialog } from '@/features/question-bank/components/QuestionBankImportDialog'
import { QuestionBankItem } from '@/features/question-bank/components/QuestionBankItem'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { useText } from '@/locales'

// QuestionBankList is the control panel: a search field and the shelf actions on top, the banks on a scrolling
// body underneath. The rows sit edge to edge - no gaps between them and none against the panel - so the list reads
// as one column rather than a stack of cards.
export function QuestionBankList() {
  const text = useText()
  const messages = text.questionBank
  const banks = useQuestionBankStore((state) => state.banks)
  const selectedKey = useQuestionBankStore((state) => state.selectedKey)
  const select = useQuestionBankStore((state) => state.select)
  const reload = useQuestionBankStore((state) => state.reload)
  const [query, setQuery] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)

  // The filter stays local to the panel: it narrows what the person is looking at, and nothing outside the list
  // needs to know about it.
  const visibleBanks = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = needle
      ? banks.filter((bank) =>
          [bank.name, bank.description, ...bank.tags].some((field) =>
            field.toLowerCase().includes(needle),
          ),
        )
      : banks
    // Pinned banks float to the top, the most recently pinned first, because the pin moment is the sort key. The
    // sort is stable, so the unpinned rows keep exactly the order the shelf returned.
    return [...filtered].sort((left, right) => (right.pinnedAt ?? 0) - (left.pinnedAt ?? 0))
  }, [banks, query])

  return (
    <>
      <section className="flex w-1/3 min-w-0 flex-col border-r">
        {/* The header is bottom aligned: the field and the menu keep their baseline against the divider even when one
            of them grows. */}
        <header className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
          <InputGroup className="flex-1">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.searchPlaceholder}
            />
          </InputGroup>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" aria-label={messages.actionsLabel} />}
            >
              <EllipsisVerticalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setImportOpen(true)}>
                  <UploadIcon />
                  {messages.actionImport}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setExportOpen(true)}>
                  <DownloadIcon />
                  {messages.actionExport}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => reload()}>
                  <RefreshCwIcon />
                  {messages.actionReload}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <div
          role="listbox"
          aria-label={messages.listLabel}
          className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visibleBanks.length === 0 ? (
            // The empty shelf is centred in the whole panel, the way the canvas empty state is: a line pinned to the
            // top corner reads as a missing first row rather than as the state of the list.
            <div className="flex h-full items-center justify-center p-4">
              <p className="text-center text-sm text-muted-foreground">{messages.emptyList}</p>
            </div>
          ) : (
            visibleBanks.map((bank) => (
              <QuestionBankItem
                key={bank.key}
                bank={bank}
                active={bank.key === selectedKey}
                onSelect={select}
              />
            ))
          )}
        </div>
      </section>
      <QuestionBankImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <QuestionBankExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        defaultBankKey={selectedKey}
      />
    </>
  )
}

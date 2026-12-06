import {
  BookmarkIcon,
  ChartColumnIcon,
  FileStackIcon,
  InfoIcon,
  LibraryBigIcon,
  Settings2Icon,
} from 'lucide-react'
import { useState } from 'react'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { QuestionBankAnalysis } from '@/features/question-bank/components/QuestionBankAnalysis'
import { QuestionBankConfig } from '@/features/question-bank/components/QuestionBankConfig'
import { QuestionBankList } from '@/features/question-bank/components/QuestionBankList'
import { QuestionBankMeta } from '@/features/question-bank/components/QuestionBankMeta'
import { QuestionBankSources } from '@/features/question-bank/components/QuestionBankSources'
import { QuestionBankStatus } from '@/features/question-bank/components/QuestionBankStatus'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { useText } from '@/locales'

// QuestionBankTab names the panels the canvas can show. The set is the same for every bank, so the footer reads as
// a fixed part of the canvas rather than something each bank brings along.
type QuestionBankTab = 'meta' | 'qsources' | 'analysis' | 'collection' | 'config'

// QuestionBankPage splits the page 1:2: the control panel on the left lists the shelf and owns its actions, the
// canvas on the right shows the bank the panel has selected. Both headers are the same height and bottom aligned so
// the two halves read as one bar.
export function QuestionBankPage() {
  const text = useText()
  const messages = text.questionBank
  const banks = useQuestionBankStore((state) => state.banks)
  const selectedKey = useQuestionBankStore((state) => state.selectedKey)
  const [tab, setTab] = useState<QuestionBankTab>('meta')
  const activeBank = banks.find((bank) => bank.key === selectedKey)

  return (
    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <QuestionBankList />
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Halved: the left half names the open bank, the right one carries its status line, which grows from the
            right edge inwards as badges are added. */}
        <header className="grid h-10 shrink-0 grid-cols-2 items-center gap-4 border-b px-2">
          <h1 className="min-w-0 truncate text-sm font-medium">
            {activeBank?.name ?? messages.noSelection}
          </h1>
          {/* The status cell clips from its left edge when the window runs out of room, so the last badge - the one
              nearest the right border - is the one that stays readable. */}
          <div className="min-w-0 overflow-hidden">
            {activeBank ? (
              <QuestionBankStatus bank={activeBank} />
            ) : (
              <span className="block truncate text-right text-xs text-muted-foreground">
                {messages.noSelection}
              </span>
            )}
          </div>
        </header>
        {activeBank ? (
          <Tabs
            value={tab}
            onValueChange={(next) => setTab(next as QuestionBankTab)}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <TabsContent value="meta" className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <QuestionBankMeta key={activeBank.key} bank={activeBank} />
            </TabsContent>
            <TabsContent value="qsources" className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <QuestionBankSources bank={activeBank} />
            </TabsContent>
            <TabsContent value="analysis" className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <QuestionBankAnalysis bank={activeBank} />
            </TabsContent>
            <TabsContent value="collection" className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {/* Collection is per person, not per bank, so the panel opens on its own empty line rather than
                  borrowing anything from the bank behind it. */}
              <div className="flex h-full min-h-40 items-center justify-center p-6">
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <BookmarkIcon />
                    </EmptyMedia>
                    <EmptyTitle>{messages.collectionEmptyTitle}</EmptyTitle>
                    <EmptyDescription>{messages.collectionEmptyDescription}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </div>
            </TabsContent>
            <TabsContent value="config" className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <QuestionBankConfig key={activeBank.key} bank={activeBank} />
            </TabsContent>
            {/* The footer matches the header height and keeps the list inset by the same small gap on every side,
                so the two bars frame the canvas evenly. */}
            <footer className="h-10 shrink-0 border-t p-1">
              <TabsList className="h-full w-full">
                <Tooltip>
                  <TooltipTrigger
                    render={<TabsTrigger value="meta" aria-label={messages.tabMeta} />}
                  >
                    <InfoIcon />
                  </TooltipTrigger>
                  <TooltipContent>{messages.tabMeta}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={<TabsTrigger value="qsources" aria-label={messages.tabQsources} />}
                  >
                    <FileStackIcon />
                  </TooltipTrigger>
                  <TooltipContent>{messages.tabQsources}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={<TabsTrigger value="analysis" aria-label={messages.tabAnalysis} />}
                  >
                    <ChartColumnIcon />
                  </TooltipTrigger>
                  <TooltipContent>{messages.tabAnalysis}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={<TabsTrigger value="collection" aria-label={messages.tabCollection} />}
                  >
                    <BookmarkIcon />
                  </TooltipTrigger>
                  <TooltipContent>{messages.tabCollection}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={<TabsTrigger value="config" aria-label={messages.tabConfig} />}
                  >
                    <Settings2Icon />
                  </TooltipTrigger>
                  <TooltipContent>{messages.tabConfig}</TooltipContent>
                </Tooltip>
              </TabsList>
            </footer>
          </Tabs>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LibraryBigIcon />
                </EmptyMedia>
                <EmptyTitle>{messages.emptyTitle}</EmptyTitle>
                <EmptyDescription>{messages.emptyDescription}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        )}
      </section>
    </div>
  )
}

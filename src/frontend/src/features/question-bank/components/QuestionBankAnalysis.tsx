import type { Locale } from 'date-fns'
import { enUS, zhCN } from 'date-fns/locale'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  CalendarHeatmap,
  CalendarHeatmapBlock,
  CalendarHeatmapBody,
  CalendarHeatmapFooter,
  CalendarHeatmapLegend,
  CalendarHeatmapStat,
} from '@/components/heatmap/calendar-heatmap'
import {
  DateHeatmap,
  DateHeatmapBlock,
  DateHeatmapBody,
  DateHeatmapFooter,
  DateHeatmapLegend,
  DateHeatmapStat,
} from '@/components/heatmap/date-heatmap'
import {
  StatusHeatmap,
  StatusHeatmapBlock,
  StatusHeatmapBody,
  StatusHeatmapFooter,
  StatusHeatmapLegend,
} from '@/components/heatmap/status-heatmap'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  PassRateMetric,
  SourceCoverageMetric,
} from '@/features/question-bank/components/QuestionBankAnalysisCharts'
import type { QuestionBankAnalysis } from '@/features/question-bank/models/analysis'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import { useHeatmapTooltip } from '@/hooks/useHeatmapTooltip'
import { useLocale, useText } from '@/locales'
import { heatmapOrangeScale } from '@/lib/heatmap'
import { emptyQuestionBankAnalysis, loadQuestionBankAnalysis } from '@/features/question-bank/libs/analysis'

/**
 * MetricItem frames one metric: a header that names it, and the body that draws it.
 *
 * The header is the same split the source rows use - the name on the left, the control on the right - and the body
 * folds away under it, so a bank with six metrics can be read as a list of names until one is worth opening. The body
 * is unmounted while closed, which is what keeps six charts from measuring themselves in a hidden box.
 */
function MetricItem({ title, children }: { title: string; children: ReactNode }) {
  const text = useText()
  const messages = text.questionBank
  // Folded on arrival: the tab opens as a list of names, and a metric is opened when it is worth reading.
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="grid grid-cols-2 items-center gap-2 px-3 py-1.5">
        <h2 className="min-w-0 truncate text-xs font-medium text-muted-foreground">{title}</h2>
        <div className="flex justify-end">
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
      </div>
      <CollapsibleContent keepMounted={false}>
        <div className="flex flex-col gap-2 px-3 pb-3">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

// StatusRow draws one strip of the sync and verify history, with a tooltip on every cell and a legend under it.
function StatusRow({
  label,
  data,
  statuses,
  locale,
}: {
  label: string
  data: { date: string; value: number }[]
  statuses: Record<number, string>
  locale: Locale
}) {
  const text = useText()
  const messages = text.questionBank
  const { show, hide, tooltip } = useHeatmapTooltip()

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <StatusHeatmap
        data={data}
        locale={locale}
        blockSize={10}
        blockMargin={3}
        className="mx-auto p-0"
        statusValues={Object.keys(statuses).map(Number)}
        labels={{
          statuses,
          cellLabel: messages.analysisStatusCellLabel,
          heatmapLabel: messages.analysisStatusHeatmapLabel,
          legendLabel: messages.analysisStatusLegendLabel,
        }}
      >
        <StatusHeatmapBody>
          {(cell) => (
            <StatusHeatmapBlock
              activity={cell.activity}
              dayIndex={cell.dayIndex}
              onMouseEnter={(event) =>
                show(
                  event,
                  messages.analysisStatusTooltip(
                    cell.activity.date,
                    statuses[cell.activity.value] ?? messages.statusUnknown,
                  ),
                )
              }
              onMouseLeave={hide}
            />
          )}
        </StatusHeatmapBody>
        <StatusHeatmapFooter>
          <StatusHeatmapLegend />
        </StatusHeatmapFooter>
      </StatusHeatmap>
      {tooltip}
    </div>
  )
}

// QuestionBankAnalysis reads the bank's history and draws it as a list of metrics. Each metric keeps to one block;
// the ones that carry two readings stack or sit side by side inside it.
export function QuestionBankAnalysis({ bank }: { bank: QuestionBank }) {
  const text = useText()
  const messages = text.questionBank
  const locale = useLocale()
  const dateLocale = locale === 'zh-CN' ? zhCN : enUS

  const weekTip = useHeatmapTooltip()
  const yearTip = useHeatmapTooltip()

  const [analysis, setAnalysis] = useState<QuestionBankAnalysis>(() => emptyQuestionBankAnalysis())

  useEffect(() => {
    let cancelled = false
    setAnalysis(emptyQuestionBankAnalysis())
    void loadQuestionBankAnalysis(bank)
      .then((loaded) => {
        if (!cancelled) {
          setAnalysis(loaded)
        }
      })
      .catch(() => {
        // A failed read keeps the empty dense layout instead of dropping the metrics that did load.
      })
    return () => {
      cancelled = true
    }
  }, [bank])

  const syncData = analysis.statusDays.map((day) => ({ date: day.date, value: day.sync }))
  const verifyData = analysis.statusDays.map((day) => ({ date: day.date, value: day.verify }))
  const yearData = analysis.yearDays.map((day) => ({ date: day.date, value: day.value }))

  return (
    <div className="divide-y">
      <MetricItem title={messages.analysisStatusTitle}>
        <StatusRow
          label={messages.analysisSyncRow}
          data={syncData}
          statuses={{
            0: messages.statusUnknown,
            3: messages.statusSuccess,
            2: messages.statusPartial,
            1: messages.statusFailed,
          }}
          locale={dateLocale}
        />
        <StatusRow
          label={messages.analysisVerifyRow}
          data={verifyData}
          statuses={{
            0: messages.statusUnknown,
            3: messages.statusSuccess,
            2: messages.statusPartial,
            1: messages.statusFailed,
          }}
          locale={dateLocale}
        />
      </MetricItem>
      <MetricItem title={messages.analysisWeekTitle}>
        <DateHeatmap
          data={analysis.weekHours}
          locale={dateLocale}
          colors={{ scale: heatmapOrangeScale }}
          labels={{
            cellLabel: messages.analysisWeekCellLabel,
            heatmapLabel: messages.analysisWeekHeatmapLabel,
          }}
          className="mx-auto p-0"
        >
          <DateHeatmapBody>
            {(cell) => (
              <DateHeatmapBlock
                activity={cell.activity}
                dateIndex={cell.dateIndex}
                onMouseEnter={(event) =>
                  weekTip.show(
                    event,
                    messages.analysisWeekTooltip(
                      cell.activity.date,
                      cell.activity.hour,
                      cell.activity.value,
                    ),
                  )
                }
                onMouseLeave={weekTip.hide}
              />
            )}
          </DateHeatmapBody>
          <DateHeatmapFooter>
            <DateHeatmapStat label={messages.analysisTotal} />
            <DateHeatmapLegend />
          </DateHeatmapFooter>
        </DateHeatmap>
        {weekTip.tooltip}
      </MetricItem>
      <MetricItem title={messages.analysisYearTitle}>
        <CalendarHeatmap
          data={yearData}
          weekStart={1}
          locale={dateLocale}
          colors={{ scale: heatmapOrangeScale }}
          labels={{
            cellLabel: messages.analysisYearCellLabel,
            heatmapLabel: messages.analysisYearHeatmapLabel,
          }}
          className="mx-auto p-0"
        >
          <CalendarHeatmapBody hideYearLabels>
            {(cell) => (
              <CalendarHeatmapBlock
                activity={cell.activity}
                dayIndex={cell.dayIndex}
                weekIndex={cell.weekIndex}
                onMouseEnter={(event) =>
                  yearTip.show(
                    event,
                    messages.analysisYearTooltip(cell.activity.date, cell.activity.value),
                  )
                }
                onMouseLeave={yearTip.hide}
              />
            )}
          </CalendarHeatmapBody>
          <CalendarHeatmapFooter>
            <CalendarHeatmapStat label={messages.analysisTotal} />
            <CalendarHeatmapLegend
              labels={{ less: messages.legendLess, more: messages.legendMore }}
            />
          </CalendarHeatmapFooter>
        </CalendarHeatmap>
        {yearTip.tooltip}
      </MetricItem>
      <MetricItem title={messages.analysisSourcesTitle}>
        <SourceCoverageMetric analysis={analysis} />
      </MetricItem>
      <MetricItem title={messages.analysisPassRateTitle}>
        <PassRateMetric analysis={analysis} />
      </MetricItem>
    </div>
  )
}

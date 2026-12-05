import { Pie, PieChart } from 'recharts'
import type { ChartConfig } from '@/components/ui/chart'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { QuestionBankAnalysis } from '@/features/question-bank/models/analysis'
import { useText } from '@/locales'

// pieColors cycles the slices. The theme's chart tokens are all grey steps, so a pie built from them would read as
// one shape with no boundaries; these stay distinguishable in both schemes.
const pieColors = ['#3fb950', '#58a6ff', '#d29922', '#a371f7', '#db6d28', '#f778ba']

/** PieRow is one slice: an identity, the label it prints, and the amount it carries. */
type PieRow = { key: string; name: string; value: number }

// Donut draws one pie with its legend underneath. The legend is the footer that names what each slice is, which a
// pie on its own cannot do.
function Donut({ rows }: { rows: PieRow[] }) {
  const config: ChartConfig = Object.fromEntries(
    rows.map((row, index) => [
      row.key,
      { label: row.name, color: pieColors[index % pieColors.length] },
    ]),
  )
  const data = rows.map((row) => ({ ...row, fill: `var(--color-${row.key})` }))

  return (
    <ChartContainer config={config} className="mx-auto aspect-square max-h-44">
      <PieChart>
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="name" />} />
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={28} outerRadius={52} strokeWidth={2} />
        <ChartLegend content={<ChartLegendContent nameKey="name" />} />
      </PieChart>
    </ChartContainer>
  )
}

// SourceCoverageMetric answers two questions side by side: which practised sources carry the work, and how much of
// the shelf has been opened at all.
export function SourceCoverageMetric({ analysis }: { analysis: QuestionBankAnalysis }) {
  const text = useText()
  const messages = text.questionBank

  const practisedRows: PieRow[] = analysis.sources.map((source) => ({
    key: source.key,
    name: source.name,
    value: source.answered,
  }))
  const coverageRows: PieRow[] = [
    {
      key: 'practised',
      name: messages.analysisPractisedLabel,
      value: analysis.practisedSources,
    },
    {
      key: 'unpractised',
      name: messages.analysisUnpractisedLabel,
      value: Math.max(0, analysis.totalSources - analysis.practisedSources),
    },
  ]

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{messages.analysisPractisedSourcesLabel}</p>
        <Donut rows={practisedRows} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{messages.analysisCoverageLabel}</p>
        <Donut rows={coverageRows} />
      </div>
    </div>
  )
}

// PassRateMetric puts the split beside its headline: the donut shows how the passes are spread over the sources and
// the number states the average the whole bank lands on.
export function PassRateMetric({ analysis }: { analysis: QuestionBankAnalysis }) {
  const text = useText()
  const messages = text.questionBank

  // The legend names each source with its own rate, which is how the per source figure stays visible next to the
  // average.
  const rows: PieRow[] = analysis.sources.map((source) => ({
    key: source.key,
    name: `${source.name} · ${Math.round((source.passed / Math.max(1, source.answered)) * 100)}%`,
    value: source.passed,
  }))
  const percent = Math.round(analysis.averagePassRate * 100)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{messages.analysisPassedSourcesLabel}</p>
          <Donut rows={rows} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-xs text-muted-foreground">{messages.analysisAverageLabel}</p>
          <div className="flex flex-1 items-center justify-center">
            <span className="text-3xl font-semibold tabular-nums">{percent}%</span>
          </div>
        </div>
      </div>
      {/* The per source rate is a number to read across, not to compare by area, so it gets a table rather than a
          second ring. The box is fixed height and scrolls instead of stacking every source under the chart. */}
      {/* Half the item wide and centred: the table then sits under the two controls as the third corner of a
          triangle rather than stretching past them. */}
      <div className="mx-auto flex w-full flex-col gap-1 sm:w-1/2">
        <p className="text-xs text-muted-foreground">{messages.analysisSourcePassRateLabel}</p>
        <div className="h-40 [&>[data-slot=table-container]]:h-full [&>[data-slot=table-container]]:overflow-y-auto [&>[data-slot=table-container]]:[scrollbar-width:none] [&>[data-slot=table-container]]:[&::-webkit-scrollbar]:hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky top-0 z-10 bg-background">
                  {messages.analysisNameColumn}
                </TableHead>
                <TableHead className="sticky top-0 z-10 w-24 bg-background text-right">
                  {messages.analysisPercentColumn}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {analysis.sources.map((source) => (
                <TableRow key={source.key}>
                  <TableCell className="max-w-0 truncate">{source.name}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {Math.round((source.passed / Math.max(1, source.answered)) * 100)}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}

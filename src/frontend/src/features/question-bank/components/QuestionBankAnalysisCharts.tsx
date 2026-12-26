import { useCallback, useState } from 'react'
import { Label, Pie, PieChart, Sector } from 'recharts'
import type { PieSectorShapeProps } from 'recharts'
import type { ChartConfig } from '@/components/ui/chart'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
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

type ColoredPieRow = PieRow & { color: string }

// InteractiveDonut is the donut with a picker: the chosen slice expands with an outer arc, the centre prints its
// question count, and the select carries the slice colours instead of a separate legend.
function InteractiveDonut({
  title,
  rows,
  centerLabel,
}: {
  title: string
  rows: PieRow[]
  centerLabel: string
}) {
  const coloredRows: ColoredPieRow[] = rows.map((row, index) => ({
    ...row,
    color: pieColors[index % pieColors.length],
  }))
  const selectableRows = coloredRows.filter((row) => row.value > 0)
  const [selectedKey, setSelectedKey] = useState('')
  const activeRow = selectableRows.find((row) => row.key === selectedKey) ?? selectableRows[0]
  const activeKey = activeRow?.key ?? ''
  const activeIndex = coloredRows.findIndex((row) => row.key === activeKey)
  const config: ChartConfig = Object.fromEntries(
    coloredRows.map((row) => [row.key, { label: row.name, color: row.color }]),
  )
  const data = coloredRows.map((row) => ({ ...row, fill: `var(--color-${row.key})` }))

  const renderPieShape = useCallback(
    ({ index, outerRadius = 0, ...props }: PieSectorShapeProps) => {
      if (index === activeIndex) {
        return (
          <g>
            <Sector {...props} outerRadius={outerRadius + 10} />
            <Sector
              {...props}
              outerRadius={outerRadius + 25}
              innerRadius={outerRadius + 12}
            />
          </g>
        )
      }

      return <Sector {...props} outerRadius={outerRadius} />
    },
    [activeIndex],
  )

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs text-muted-foreground">{title}</p>
        <Select
          value={activeKey}
          onValueChange={(value) => {
            if (typeof value === 'string') {
              setSelectedKey(value)
            }
          }}
        >
          <SelectTrigger
            size="sm"
            disabled={selectableRows.length === 0}
            aria-label={title}
            className="h-7 w-[150px] gap-1.5 rounded-lg px-2 text-xs"
          >
            <SelectValue>
              {() =>
                activeRow ? (
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: activeRow.color }}
                    />
                    <Tooltip>
                      <TooltipTrigger render={<span className="min-w-0 flex-1 truncate" />}>
                        {activeRow.name}
                      </TooltipTrigger>
                      <TooltipContent className="max-w-md break-all">{activeRow.name}</TooltipContent>
                    </Tooltip>
                  </span>
                ) : null
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false} className="rounded-xl">
            {selectableRows.map((row) => (
              <SelectItem key={row.key} value={row.key} label={row.name} className="rounded-lg">
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: row.color }}
                  />
                  <Tooltip>
                    <TooltipTrigger render={<span className="min-w-0 flex-1 truncate" />}>
                      {row.name}
                    </TooltipTrigger>
                    <TooltipContent side="right" align="center" className="max-w-md break-all">
                      {row.name}
                    </TooltipContent>
                  </Tooltip>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ChartContainer config={config} className="mx-auto aspect-square w-full max-w-[280px]">
        <PieChart>
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="name" />} />
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={60}
            strokeWidth={5}
            shape={renderPieShape}
          >
            <Label
              content={({ viewBox }) => {
                if (viewBox && 'cx' in viewBox && 'cy' in viewBox) {
                  return (
                    <text
                      x={viewBox.cx}
                      y={viewBox.cy}
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      <tspan
                        x={viewBox.cx}
                        y={viewBox.cy}
                        className="fill-foreground text-3xl font-bold"
                      >
                        {activeRow ? activeRow.value.toLocaleString() : '0'}
                      </tspan>
                      <tspan
                        x={viewBox.cx}
                        y={(viewBox.cy || 0) + 24}
                        className="fill-muted-foreground"
                      >
                        {centerLabel}
                      </tspan>
                    </text>
                  )
                }
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>
    </div>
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
      value: analysis.practised,
    },
    {
      key: 'unpractised',
      name: messages.analysisUnpractisedLabel,
      value: analysis.unpractised,
    },
  ]

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="min-w-0 flex-1">
        <InteractiveDonut
          title={messages.analysisPractisedSourcesLabel}
          rows={practisedRows}
          centerLabel={messages.analysisQuestionsLabel}
        />
      </div>
      <div className="min-w-0 flex-1">
        <InteractiveDonut
          title={messages.analysisCoverageLabel}
          rows={coverageRows}
          centerLabel={messages.analysisQuestionsLabel}
        />
      </div>
    </div>
  )
}

// PassRateMetric puts the split beside its headline: the donut shows how the passes are spread over the sources and
// the number states the average the whole bank lands on.
export function PassRateMetric({ analysis }: { analysis: QuestionBankAnalysis }) {
  const text = useText()
  const messages = text.questionBank

  // The donut names each source and counts its passed questions; the per source rate belongs to the table below.
  const rows: PieRow[] = analysis.sources.map((source) => ({
    key: source.key,
    name: source.name,
    value: source.passed,
  }))
  const percent = Math.round(analysis.averagePassRate * 100)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <InteractiveDonut
            title={messages.analysisPassedSourcesLabel}
            rows={rows}
            centerLabel={messages.analysisQuestionsLabel}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-7 items-center">
            <p className="text-xs text-muted-foreground">{messages.analysisAverageLabel}</p>
          </div>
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
                <TableHead className="sticky top-0 z-10 bg-background text-center">
                  {messages.analysisNameColumn}
                </TableHead>
                <TableHead className="sticky top-0 z-10 w-28 bg-background text-center">
                  {messages.analysisTotalPracticedColumn}
                </TableHead>
                <TableHead className="sticky top-0 z-10 w-24 bg-background text-center">
                  {messages.analysisPercentColumn}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {analysis.sources.map((source) => (
                <TableRow key={source.key}>
                  <TableCell className="max-w-0 text-center">
                    <Tooltip>
                      <TooltipTrigger render={<span className="mx-auto block max-w-full truncate" />}>
                        {source.name}
                      </TooltipTrigger>
                      <TooltipContent className="max-w-md break-all">{source.name}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell className="text-center tabular-nums">
                    {source.totalPracticed}
                  </TableCell>
                  <TableCell className="text-center tabular-nums">
                    {Math.round(source.passRate * 100)}%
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

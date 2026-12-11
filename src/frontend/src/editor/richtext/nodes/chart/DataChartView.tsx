import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { cn } from '@/lib/utils'
import type { ChartConfig } from '@/components/ui/chart'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'

const chartConfig: ChartConfig = {
  value: { label: 'Value', color: 'var(--chart-2)' },
}

// One size for every chart: a chart is a figure in the column, not a layout element that stretches, so the only thing
// the writer chooses is which side it leans to. max-w keeps it readable in a wide panel and inside a narrow one.
const chartWidth = 'max-w-md'

/**
 * DataChartView draws the chart a node holds.
 *
 * The node stores values, a kind and how it should sit on the page - the drawing itself belongs to the view, so a
 * chart follows the theme, resizes with the column and can be read back as data. The caption is a figure caption and
 * lives with the drawing, not in the surrounding text, so a reader moving the chart takes its label along.
 */
export function DataChartView({ node }: NodeViewProps) {
  const values = (node.attrs.values as number[] | null) ?? []
  const caption = String(node.attrs.caption ?? '')
  const kind = String(node.attrs.kind ?? 'bar')
  const align = String(node.attrs.align ?? 'center')

  const data = values.map((value, index) => ({ label: String(index + 1), value }))
  const placement =
    align === 'left' ? 'mr-auto' : align === 'right' ? 'ml-auto' : 'mx-auto'

  return (
    // A chart lays out its own content, so it can never wrap around a float: it clears instead of being drawn under it.
    <NodeViewWrapper className="clear-both my-2 block" contentEditable={false}>
      <figure className={cn('flex w-full flex-col gap-1', chartWidth, placement)}>
        <ChartContainer config={chartConfig} className="aspect-auto h-40 w-full">
          {kind === 'line' ? (
            <LineChart data={data}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} />
              <YAxis hide width={0} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
              <Line
                dataKey="value"
                type="monotone"
                stroke="var(--color-value)"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          ) : (
            <BarChart data={data}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} />
              <YAxis hide width={0} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
              <Bar dataKey="value" fill="var(--color-value)" radius={4} />
            </BarChart>
          )}
        </ChartContainer>
        {caption ? (
          <figcaption className="text-center text-xs text-muted-foreground">{caption}</figcaption>
        ) : null}
      </figure>
    </NodeViewWrapper>
  )
}

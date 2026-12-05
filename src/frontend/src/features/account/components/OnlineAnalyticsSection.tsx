import { enUS, zhCN } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import {
  CalendarHeatmap,
  CalendarHeatmapBlock,
  CalendarHeatmapBody,
  CalendarHeatmapFooter,
  CalendarHeatmapLegend,
} from '@/components/heatmap/calendar-heatmap'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SettingGroupCard } from '@/features/account/layouts/SettingGroupCard'
import { useHeatmapTooltip } from '@/hooks/useHeatmapTooltip'
import { useLocale, useText } from '@/locales'
import { heatmapScale } from '@/lib/heatmap'
import { loadOnlineDays } from '@/mocks'

const currentYear = new Date().getFullYear()

// yearOptions is the window the heatmap can show: this year and the two before it.
const yearOptions = [currentYear, currentYear - 1, currentYear - 2]

// OnlineAnalyticsSection draws one year of daily online time. The grid keeps its own height and scrolls sideways,
// which is what a year of days needs in a dialog this narrow.
export function OnlineAnalyticsSection() {
  const text = useText()
  const messages = text.account.actions
  const locale = useLocale()
  const [year, setYear] = useState(currentYear)
  const { show, hide, tooltip } = useHeatmapTooltip()

  const data = useMemo(
    () => loadOnlineDays(year).map((day) => ({ date: day.date, value: day.minutes })),
    [year],
  )

  return (
    <SettingGroupCard
      title={messages.onlineTitle}
      actions={
        <div className="flex items-center gap-2">
          <Select
            value={String(year)}
            onValueChange={(next) => {
              if (typeof next === 'string') {
                setYear(Number(next))
              }
            }}
          >
            <SelectTrigger className="w-24" aria-label={messages.onlineYear}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {yearOptions.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      }
    >
      <CalendarHeatmap
        data={data}
        weekStart={1}
        locale={locale === 'zh-CN' ? zhCN : enUS}
        colors={{ scale: heatmapScale }}
        labels={{
          cellLabel: messages.onlineCellLabel,
          heatmapLabel: messages.onlineHeatmapLabel,
        }}
        className="p-0"
      >
        <CalendarHeatmapBody hideYearLabels>
          {(cell) => (
            <CalendarHeatmapBlock
              activity={cell.activity}
              dayIndex={cell.dayIndex}
              weekIndex={cell.weekIndex}
              onMouseEnter={(event) =>
                show(event, messages.onlineTooltip(cell.activity.date, cell.activity.value))
              }
              onMouseLeave={hide}
            />
          )}
        </CalendarHeatmapBody>
        <CalendarHeatmapFooter>
          <CalendarHeatmapLegend
            labels={{ less: messages.legendLess, more: messages.legendMore }}
          />
        </CalendarHeatmapFooter>
      </CalendarHeatmap>
      {tooltip}
    </SettingGroupCard>
  )
}

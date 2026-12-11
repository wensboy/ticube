import { enUS, zhCN } from 'date-fns/locale'
import { useEffect, useMemo, useState } from 'react'
import {
  CalendarHeatmap,
  CalendarHeatmapBlock,
  CalendarHeatmapBody,
  CalendarHeatmapFooter,
  CalendarHeatmapLegend,
  CalendarHeatmapStat,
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
import { readAuth } from '@/features/auth/libs/session'
import { useHeatmapTooltip } from '@/hooks/useHeatmapTooltip'
import { useLocale, useText } from '@/locales'
import { heatmapScale } from '@/lib/heatmap'
import { userService, type UserOnlineAnalysisDto } from '@/services/biz/user'

const currentYear = new Date().getFullYear()

// yearOptions is the window the heatmap can show: this year and the two before it.
const yearOptions = [currentYear, currentYear - 1, currentYear - 2]

// emptyAnalysis is what the card holds before the first read and after a failed one: a full grid is drawn from the
// answer, so an empty one has to be spelled out rather than left as null.
const emptyAnalysis: UserOnlineAnalysisDto = { total: 0, days: [] }

// OnlineAnalyticsSection draws one year of sign in activity. The value of a day is how many times the account signed
// in that day, which is the same history the records card lists; the grid keeps its own height and scrolls sideways,
// which is what a year of days needs in a dialog this narrow.
//
// The footer prints the year total the backend computed. The grid's own sum would be the same number, but the source
// of truth is the service that counted the rows, and one subtraction cannot drift from it.
export function OnlineAnalyticsSection() {
  const text = useText()
  const messages = text.account.actions
  const loadFailed = text.account.errors.loadFailed
  const locale = useLocale()
  const [year, setYear] = useState(currentYear)
  const [analysis, setAnalysis] = useState<UserOnlineAnalysisDto>(emptyAnalysis)
  const [cardError, setCardError] = useState('')
  const { show, hide, tooltip } = useHeatmapTooltip()

  useEffect(() => {
    const auth = readAuth()
    if (!auth) {
      setAnalysis(emptyAnalysis)
      return
    }

    // Switching the year starts a new read while the previous one may still be in flight, so the answer of the older
    // call is dropped instead of painting a year the selector no longer names.
    let current = true
    userService
      .onlineAnalysis(auth, year)
      .then((next) => {
        if (current) {
          setAnalysis(next)
          setCardError('')
        }
      })
      .catch(() => {
        if (current) {
          setAnalysis(emptyAnalysis)
          setCardError(loadFailed)
        }
      })
    return () => {
      current = false
    }
  }, [year, loadFailed])

  const data = useMemo(
    () => analysis.days.map((day) => ({ date: day.date, value: day.count })),
    [analysis.days],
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
      {cardError ? <p className="mb-2 text-sm text-destructive">{cardError}</p> : null}
      <CalendarHeatmap
        data={data}
        totalCount={analysis.total}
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
          <CalendarHeatmapStat label={messages.onlineTotal} />
          <CalendarHeatmapLegend
            labels={{ less: messages.legendLess, more: messages.legendMore }}
          />
        </CalendarHeatmapFooter>
      </CalendarHeatmap>
      {tooltip}
    </SettingGroupCard>
  )
}

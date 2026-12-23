import type {
  DayCell,
  HourCell,
  QuestionBankAnalysis,
  SourcePractice,
  StatusDay,
} from '@/features/question-bank/models/analysis'
import { BANK_STATUS, type BankStatus, type QuestionBank } from '@/features/question-bank/models/bank'

// statusDaysCount is how much sync history the panel draws. Ninety days is what a status page usually keeps.
const statusDaysCount = 90

// weekDayCount and hoursPerDay describe the hourly grid: seven days, twenty four hours each.
const weekDayCount = 7
const hoursPerDay = 24

// pad keeps a date part two digits wide.
function pad(value: number): string {
  return String(value).padStart(2, '0')
}

// dateKey formats a local date without going through toISOString, which would shift the day across a time zone.
function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// hashOf turns a string into a stable number in [0, 1). Every metric below is derived from one so a bank keeps the
// same shape across renders and restarts instead of reshuffling on each paint.
function hashOf(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 100_003
  }
  return hash / 100_003
}

// statusDaysFor replays the bank's own status over the last ninety days: a failed sync or verification drags the
// following days down until the next good run, which is what the strip is meant to show.
function statusDaysFor(bank: QuestionBank, today: Date): StatusDay[] {
  const days: StatusDay[] = []
  for (let offset = statusDaysCount - 1; offset >= 0; offset -= 1) {
    const date = new Date(today)
    date.setDate(date.getDate() - offset)
    const key = dateKey(date)
    const roll = hashOf(`${bank.key}:${key}`)
    const sync: BankStatus = roll > 0.06 ? BANK_STATUS.success : BANK_STATUS.failed
    days.push({ date: key, sync, verify: bank.verifyStatus })
  }
  return days
}

// weekHoursFor fills the hour grid for the last seven days. Evenings carry the practice, mornings stay empty.
function weekHoursFor(bank: QuestionBank, today: Date): HourCell[] {
  const cells: HourCell[] = []
  for (let offset = weekDayCount - 1; offset >= 0; offset -= 1) {
    const date = new Date(today)
    date.setDate(date.getDate() - offset)
    const key = dateKey(date)
    for (let hour = 0; hour < hoursPerDay; hour += 1) {
      const roll = hashOf(`${bank.key}:${key}:${hour}`)
      const working = hour >= 8 && hour <= 23
      cells.push({ date: key, hour, value: working && roll > 0.55 ? Math.round(1 + roll * 24) : 0 })
    }
  }
  return cells
}

// yearDaysFor fills one entry per day of the current year, stopping at today.
function yearDaysFor(bank: QuestionBank, today: Date): DayCell[] {
  const days: DayCell[] = []
  const cursor = new Date(today.getFullYear(), 0, 1)
  while (cursor.getTime() <= today.getTime()) {
    const key = dateKey(cursor)
    const roll = hashOf(`${bank.key}:year:${key}`)
    days.push({ date: key, value: roll > 0.3 ? Math.round(roll * 60) : 0 })
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

// sourcesFor spreads the bank's practiced sources: the first few carry the progress, the rest stay at zero so the
// practiced / unpracticed split has something to show.
function sourcesFor(bank: QuestionBank): SourcePractice[] {
  const practiced = Math.max(1, Math.ceil(bank.sources.length * 0.6))
  return bank.sources.slice(0, practiced).map((source) => {
    const answered = Math.min(
      source.count,
      Math.max(1, Math.round(source.count * (0.2 + hashOf(source.key) * 0.6))),
    )
    const passed = Math.max(0, Math.round(answered * (0.55 + hashOf(`${source.key}:pass`) * 0.4)))
    return { key: source.key, name: source.name, answered, passed }
  })
}

// analysisFor assembles every metric from the bank and the day it was asked about.
export function questionBankAnalysisMock(bank: QuestionBank): QuestionBankAnalysis {
  const today = new Date()
  const sources = sourcesFor(bank)
  const answered = sources.reduce((sum, source) => sum + source.answered, 0)
  const passed = sources.reduce((sum, source) => sum + source.passed, 0)

  return {
    statusDays: statusDaysFor(bank, today),
    weekHours: weekHoursFor(bank, today),
    yearDays: yearDaysFor(bank, today),
    sources,
    totalSources: bank.sources.length,
    practisedSources: sources.length,
    averagePassRate: answered === 0 ? 0 : passed / answered,
  }
}

import type {
  DayCell,
  HourCell,
  QuestionBankAnalysis,
  SourcePractice,
  StatusDay,
} from '@/features/question-bank/models/analysis'
import type { BankStatus, QuestionBank } from '@/features/question-bank/models/bank'
import {
  questionBankService,
  type PassRatePerSourceDto,
  type PractisedSourceDto,
  type PracticeLastWeekDto,
  type PracticeLastYearDto,
  type SyncStateDto,
  type VerificationStateDto,
} from '@/services/biz/questionbank'

const statusDaysCount = 90
const weekDayCount = 7
const hoursPerDay = 24
const secondsPerDay = 86400

// pad keeps a date part two digits wide.
function pad(value: number): string {
  return String(value).padStart(2, '0')
}

// dateKey formats a local date without going through toISOString, which would shift the day across a time zone.
function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// startOfDay answers local midnight of a date.
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

// addDays returns a new local date shifted by the given number of days.
function addDays(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount)
}

// lastDays answers the local day starts of a window ending at today, oldest first.
function lastDays(count: number, today: Date): Date[] {
  const days: Date[] = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    days.push(addDays(startOfDay(today), -offset))
  }
  return days
}

// unixAt answers the unix seconds of a local day start.
function unixAt(date: Date): number {
  return Math.floor(date.getTime() / 1000)
}

// buildStatusDays binds the backend's fixed length status slots to the dense day window ending today. Slot order is
// oldest first and unfilled slots already arrive as state 0 from the backend.
function buildStatusDays(
  syncSlots: SyncStateDto[],
  verifySlots: VerificationStateDto[],
  today: Date,
): StatusDay[] {
  const days = lastDays(statusDaysCount, today)
  return days.map((day, index) => ({
    date: dateKey(day),
    sync: (syncSlots[index]?.state ?? 0) as BankStatus,
    verify: (verifySlots[index]?.state ?? 0) as BankStatus,
  }))
}

// buildWeekHours uses the backend's 7*24 hourly slots when present, or fills an empty local grid before the read lands.
function buildWeekHours(records: PracticeLastWeekDto[], today: Date): HourCell[] {
  if (records.length > 0) {
    return records.map((record) => ({
      date: dateKey(new Date(record.timestamp * 1000)),
      hour: record.period,
      value: record.count,
    }))
  }
  const cells: HourCell[] = []
  for (const day of lastDays(weekDayCount, today)) {
    const date = dateKey(day)
    for (let hour = 0; hour < hoursPerDay; hour += 1) {
      cells.push({ date, hour, value: 0 })
    }
  }
  return cells
}

// buildYearDays uses the backend's daily slots when present, or fills the current calendar year before the read lands.
function buildYearDays(records: PracticeLastYearDto[], today: Date): DayCell[] {
  if (records.length > 0) {
    return records.map((record) => ({
      date: dateKey(new Date(record.timestamp * 1000)),
      value: record.count,
    }))
  }
  const year = today.getFullYear()
  const cells: DayCell[] = []
  for (
    let cursor = new Date(year, 0, 1);
    cursor.getFullYear() === year;
    cursor = addDays(cursor, 1)
  ) {
    cells.push({ date: dateKey(cursor), value: 0 })
  }
  return cells
}

// buildSources merges each source's practised count with its pass rate.
function buildSources(practisedSources: PractisedSourceDto[], passRates: PassRatePerSourceDto[]): SourcePractice[] {
  const rateByID = new Map(passRates.map((rate) => [rate.id, rate]))
  const rateByKey = new Map(passRates.map((rate) => [rate.key, rate]))
  const sources: SourcePractice[] = []
  for (const source of practisedSources) {
    const rate = rateByID.get(source.id) ?? rateByKey.get(source.key)
    const answered = source.practised
    const passed = rate?.passed ?? 0
    if (answered === 0 && passed === 0) {
      continue
    }
    sources.push({
      key: source.key || rate?.key || '',
      name: source.name || rate?.name || '',
      answered,
      passed,
      totalPracticed: rate?.total ?? 0,
      passRate: rate?.passRate ?? 0,
    })
  }
  return sources
}

/** emptyQuestionBankAnalysis answers the layout with dense empty grids, used before the backend answers. */
export function emptyQuestionBankAnalysis(today = new Date()): QuestionBankAnalysis {
  return {
    statusDays: buildStatusDays([], [], today),
    weekHours: buildWeekHours([], today),
    yearDays: buildYearDays([], today),
    sources: [],
    practised: 0,
    unpractised: 0,
    averagePassRate: 0,
  }
}

/** loadQuestionBankAnalysis reads every analysis group of one bank and assembles the model the tab renders. */
export async function loadQuestionBankAnalysis(bank: QuestionBank, today = new Date()): Promise<QuestionBankAnalysis> {
  const todayStart = startOfDay(today)
  // A slot day is aligned by ending the window at tomorrow's local midnight, so the rightmost slot is today.
  const windowEnd = unixAt(addDays(todayStart, 1))
  const weekSince = unixAt(addDays(todayStart, -(weekDayCount - 1)))
  const yearSince = unixAt(new Date(todayStart.getFullYear(), 0, 1))
  const [syncSlots, verifySlots, weekRecords, yearRecords, practisedSources, split, passRates, average] =
    await Promise.all([
      questionBankService.retrieveSyncState({
        bankKey: bank.key,
        now: windowEnd,
        len: statusDaysCount,
        scan: secondsPerDay,
      }),
      questionBankService.retrieveVerificationState({
        bankKey: bank.key,
        now: windowEnd,
        len: statusDaysCount,
        scan: secondsPerDay,
      }),
      questionBankService.retrievePracticeLastWeek({ bankKey: bank.key, since: weekSince }),
      questionBankService.retrievePracticeLastYear({ bankKey: bank.key, since: yearSince }),
      questionBankService.retrievePractisedSources({ bankKey: bank.key }),
      questionBankService.retrievePractisedVsUnpractised({ bankKey: bank.key }),
      questionBankService.retrievePassRatePerSource({ bankKey: bank.key }),
      questionBankService.retrieveAveragePassRate({ bankKey: bank.key }),
    ])

  return {
    statusDays: buildStatusDays(syncSlots, verifySlots, today),
    weekHours: buildWeekHours(weekRecords, today),
    yearDays: buildYearDays(yearRecords, today),
    sources: buildSources(practisedSources, passRates),
    practised: split.practised,
    unpractised: split.unpractised,
    averagePassRate: average.averagePassRate,
  }
}

import type { BankStatus } from '@/features/question-bank/models/bank'

/** StatusDay is one day of the sync and verify history. */
export type StatusDay = {
  /** date is yyyy-MM-dd. */
  date: string
  sync: BankStatus
  verify: BankStatus
}

/** HourCell is one hour of the past week. */
export type HourCell = {
  /** date is yyyy-MM-dd. */
  date: string
  /** hour runs 0 to 23. */
  hour: number
  /** value is how many questions were practised in that hour. */
  value: number
}

/** DayCell is one day of the current year. */
export type DayCell = {
  /** date is yyyy-MM-dd. */
  date: string
  /** value is how many questions were practised that day. */
  value: number
}

/** SourcePractice is what one practised source contributed so far. */
export type SourcePractice = {
  key: string
  name: string
  /** answered is how many questions of the source were attempted. */
  answered: number
  /** passed is how many of those were answered correctly. */
  passed: number
  /** totalPracticed is the source's total practice attempts across its live chunks. */
  totalPracticed: number
  /** passRate is the backend's pass rate of the source, in the range 0 to 1. */
  passRate: number
}

/** QuestionBankAnalysis is everything the analysis tab draws for one bank. */
export type QuestionBankAnalysis = {
  /** statusDays is the sync and verify outcome per day, oldest first. */
  statusDays: StatusDay[]
  /** weekHours is the practice count per hour over the last seven days. */
  weekHours: HourCell[]
  /** yearDays is the practice count per day of the current year. */
  yearDays: DayCell[]
  /** sources is what each practised source contributed so far. */
  sources: SourcePractice[]
  /** practised and unpractised split the bank's chunks. */
  practised: number
  unpractised: number
  /** averagePassRate is the average pass rate across sources, in the range 0 to 1. */
  averagePassRate: number
}

import type { OnlineDay, SessionAction, SessionRecord } from '@/features/account/models/session'

// sessionRecordCount is how much history the mock holds; the card only ever shows the newest few.
const sessionRecordCount = 60

// sessionActions cycles the verbs a sign in history records, newest first, so the column shows a plausible mix.
const sessionActions: SessionAction[] = ['sign_out', 'sign_in', 'sign_out', 'sign_in']

// pad keeps a date part two digits wide.
function pad(value: number): string {
  return String(value).padStart(2, '0')
}

// formatSessionTime prints yyyy/MM/dd HH:mm:ss. It lives in the mock because the real backend is what formats a
// timestamp; the renderer never does.
function formatSessionTime(timestamp: number): string {
  const date = new Date(timestamp)
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

// sessionRecordsMock is built once so ids and times stay put while the dialog re-renders. Index 0 is the newest
// row, which is also the highest id, so the table sorts by id descending and reads newest first.
export const sessionRecordsMock: SessionRecord[] = Array.from(
  { length: sessionRecordCount },
  (_, index) => ({
    id: sessionRecordCount - index,
    action: sessionActions[index % sessionActions.length],
    time: formatSessionTime(Date.now() - index * 97 * 60 * 1000),
  }),
)

// hashDate turns a date into a stable number, so one day keeps the same online time across renders and restarts
// instead of jumping on each paint.
function hashDate(date: string): number {
  let hash = 0
  for (let index = 0; index < date.length; index += 1) {
    hash = (hash * 31 + date.charCodeAt(index)) % 100_003
  }
  return hash / 100_003
}

// onlineDaysMock returns one entry per day of the year. Days still ahead hold zero: the account has not been
// online yet, and a filled future cell would read as data.
export function onlineDaysMock(year: number): OnlineDay[] {
  const days: OnlineDay[] = []
  const today = new Date()
  const cursor = new Date(year, 0, 1)
  while (cursor.getFullYear() === year) {
    const date = `${year}-${pad(cursor.getMonth() + 1)}-${pad(cursor.getDate())}`
    const roll = hashDate(date)
    const online = cursor.getTime() <= today.getTime() && roll > 0.18
    days.push({ date, minutes: online ? Math.round(15 + roll * 240) : 0 })
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

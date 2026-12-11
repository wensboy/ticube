import { useEffect, useState } from 'react'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { SettingGroupCard } from '@/features/account/layouts/SettingGroupCard'
import { readAuth } from '@/features/auth/libs/session'
import { useText } from '@/locales'
import { userService, type UserSessionAction, type UserSessionRecordDto } from '@/services/biz/user'

// limitOptions is the window the table can show. The history holds far more rows than any of them.
const limitOptions = [5, 10, 15, 20, 25] as const

// SessionRecordsSection lists the account's session history. The rows arrive newest first from the backend and the
// select decides how many of them are asked for, so the table never holds more than it shows.
export function SessionRecordsSection() {
  const text = useText()
  const messages = text.account.actions
  const loadFailed = text.account.errors.loadFailed
  const [records, setRecords] = useState<UserSessionRecordDto[]>([])
  const [limit, setLimit] = useState<number>(limitOptions[0])
  const [cardError, setCardError] = useState('')

  useEffect(() => {
    const auth = readAuth()
    if (!auth) {
      setRecords([])
      return
    }

    // A select change starts a new read while the previous one may still be in flight, so the answer of the older
    // call is dropped instead of overwriting the rows of the limit currently shown.
    let current = true
    userService
      .sessionRecords(auth, limit)
      .then((next) => {
        if (current) {
          setRecords(next)
          setCardError('')
        }
      })
      .catch(() => {
        if (current) {
          setRecords([])
          setCardError(loadFailed)
        }
      })
    return () => {
      current = false
    }
  }, [limit, loadFailed])

  const actionLabels: Record<UserSessionAction, string> = {
    sign_in: messages.actionSignIn,
    sign_out: messages.actionSignOut,
    sign_up: messages.actionSignUp,
    sign_down: messages.actionSignDown,
  }

  return (
    <SettingGroupCard
      title={messages.sessionTitle}
      actions={
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{messages.sessionLimit}</span>
          <Select
            value={String(limit)}
            onValueChange={(next) => {
              if (typeof next === 'string') {
                setLimit(Number(next))
              }
            }}
          >
            <SelectTrigger className="w-20" aria-label={messages.sessionLimit}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {limitOptions.map((option) => (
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
      {/* The height is the one five rows need, and it stays put when the select grows the window: extra rows
          scroll under a header that does not move. The scrolling box has to be the table's own wrapper, because
          that is the scrollport a sticky header resolves against; it is reached through its data slot since the
          component does not forward a className to it. The bar itself is hidden: the count select is the visible
          control, and a second scroll affordance inside a card only adds noise. */}
      <div className="h-56 [&>[data-slot=table-container]]:h-full [&>[data-slot=table-container]]:overflow-y-auto [&>[data-slot=table-container]]:[scrollbar-width:none] [&>[data-slot=table-container]]:[&::-webkit-scrollbar]:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="sticky top-0 z-10 w-16 bg-card">{messages.columnId}</TableHead>
              <TableHead className="sticky top-0 z-10 bg-card">{messages.columnAction}</TableHead>
              <TableHead className="sticky top-0 z-10 bg-card">{messages.columnTime}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="text-muted-foreground">
                  {cardError || messages.sessionEmpty}
                </TableCell>
              </TableRow>
            ) : (
              records.map((record) => (
                <TableRow key={record.id}>
                  <TableCell>{record.id}</TableCell>
                  <TableCell>{actionLabels[record.action]}</TableCell>
                  <TableCell className="tabular-nums">{record.time}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </SettingGroupCard>
  )
}

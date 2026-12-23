import { CheckIcon, CircleHelpIcon, ListXIcon, XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { BANK_STATUS, type BankStatus, type QuestionBank } from '@/features/question-bank/models/bank'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// The badge palette follows the shared numeric status scale: 0 unknown gray, 1 failed red, 2 partial amber, 3 success
// green. The palette carries no success or warning token, so those two use the closest palette step; the failure tone
// keeps the destructive token that already exists.
const okClass = 'border-green-500/30 bg-green-500/10 text-green-600 dark:text-green-400'
const partialClass = 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
const unknownClass = 'border-muted-foreground/30 bg-muted text-muted-foreground'

function statusClass(status: BankStatus): string {
  if (status === BANK_STATUS.success) {
    return okClass
  }
  if (status === BANK_STATUS.partial) {
    return partialClass
  }
  if (status === BANK_STATUS.unknown) {
    return unknownClass
  }
  return ''
}

function StatusGlyph({ status }: { status: BankStatus }) {
  if (status === BANK_STATUS.success) {
    return <CheckIcon data-icon="inline-start" />
  }
  if (status === BANK_STATUS.partial) {
    return <ListXIcon data-icon="inline-start" />
  }
  if (status === BANK_STATUS.unknown) {
    return <CircleHelpIcon data-icon="inline-start" />
  }
  return <XIcon data-icon="inline-start" />
}

// QuestionBankStatus prints the two facts the backend knows about a bank and the interface has no room to spell
// out: whether it is mapped in the database, and whether its files parsed. The wording never changes, only the
// colour and the glyph do, so the pair reads as a status line rather than two sentences.
export function QuestionBankStatus({
  bank,
  className,
}: {
  bank: QuestionBank
  className?: string
}) {
  const text = useText()
  const messages = text.questionBank

  const syncAria =
    bank.syncStatus === BANK_STATUS.success
      ? messages.syncOk
      : bank.syncStatus === BANK_STATUS.failed
        ? messages.syncFailed
        : bank.syncStatus === BANK_STATUS.partial
          ? messages.statusPartial
          : messages.statusUnknown
  const verifyAria =
    bank.verifyStatus === BANK_STATUS.success
      ? messages.verifyOk
      : bank.verifyStatus === BANK_STATUS.partial
        ? messages.verifyPartial
        : bank.verifyStatus === BANK_STATUS.failed
          ? messages.verifyFailed
          : messages.statusUnknown
  const syncText =
    bank.syncStatus === BANK_STATUS.success
      ? messages.syncBadge
      : bank.syncStatus === BANK_STATUS.failed
        ? messages.statusFailed
        : bank.syncStatus === BANK_STATUS.partial
          ? messages.statusPartial
          : messages.statusUnknown
  const verifyText =
    bank.verifyStatus === BANK_STATUS.success
      ? messages.verifyBadge
      : bank.verifyStatus === BANK_STATUS.partial
        ? messages.statusPartial
        : bank.verifyStatus === BANK_STATUS.failed
          ? messages.statusFailed
          : messages.statusUnknown

  return (
    <div className={cn('flex min-w-0 items-center justify-end gap-1.5', className)}>
      <Badge
        variant={bank.syncStatus === BANK_STATUS.failed ? 'destructive' : 'outline'}
        className={cn(statusClass(bank.syncStatus))}
        aria-label={syncAria}
      >
        <StatusGlyph status={bank.syncStatus} />
        {syncText}
      </Badge>
      <Badge
        variant={bank.verifyStatus === BANK_STATUS.failed ? 'destructive' : 'outline'}
        className={cn(statusClass(bank.verifyStatus))}
        aria-label={verifyAria}
      >
        <StatusGlyph status={bank.verifyStatus} />
        {verifyText}
      </Badge>
    </div>
  )
}

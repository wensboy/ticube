import { CheckIcon, ListXIcon, XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// okClass and partialClass tone a status badge. The palette carries no success or warning token, so those two use
// the closest palette step; the failure tone keeps the destructive token that already exists.
const okClass = 'border-green-500/30 bg-green-500/10 text-green-600 dark:text-green-400'
const partialClass = 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'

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

  const synced = bank.syncStatus === 'ok'
  const verified = bank.verifyStatus === 'ok'
  const partlyVerified = bank.verifyStatus === 'partial'
  const VerifyIcon = verified ? CheckIcon : partlyVerified ? ListXIcon : XIcon

  return (
    <div className={cn('flex min-w-0 items-center justify-end gap-1.5', className)}>
      <Badge
        variant={synced ? 'outline' : 'destructive'}
        className={cn(synced && okClass)}
        aria-label={synced ? messages.syncOk : messages.syncFailed}
      >
        {synced ? (
          <CheckIcon data-icon="inline-start" />
        ) : (
          <XIcon data-icon="inline-start" />
        )}
        {messages.syncBadge}
      </Badge>
      <Badge
        variant={verified || partlyVerified ? 'outline' : 'destructive'}
        className={cn(verified && okClass, partlyVerified && partialClass)}
        aria-label={
          verified
            ? messages.verifyOk
            : partlyVerified
              ? messages.verifyPartial
              : messages.verifyFailed
        }
      >
        <VerifyIcon data-icon="inline-start" />
        {messages.verifyBadge}
      </Badge>
    </div>
  )
}

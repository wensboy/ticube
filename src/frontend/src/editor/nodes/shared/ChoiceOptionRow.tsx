import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * ChoiceOptionRow is the look every option shares: a letter that answers a press, and the option's own content
 * beside it.
 *
 * It is presentation only. Which option may be marked - one, several, or a fixed pair - is decided by the view that
 * uses it, because that is the one thing the three question types do not have in common.
 */
export function ChoiceOptionRow({
  label,
  selected,
  selectLabel,
  onSelect,
  children,
}: {
  label: string
  selected: boolean
  selectLabel: string
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'my-1 flex items-center gap-2 rounded-md border px-2 py-1.5 transition-colors',
        selected ? 'border-primary/60 bg-primary/5' : 'border-border',
      )}
    >
      <button
        type="button"
        contentEditable={false}
        aria-label={selectLabel}
        aria-pressed={selected}
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border text-[0.7rem] font-medium',
          selected
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-input text-muted-foreground',
        )}
        // Without this the caret would move into the option instead of the letter answering the press.
        onMouseDown={(event) => event.preventDefault()}
        onClick={onSelect}
      >
        {label}
      </button>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

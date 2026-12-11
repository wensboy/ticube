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
  shape = 'circle',
  hitArea = 'mark',
  verdict = null,
  children,
}: {
  label: string
  selected: boolean
  selectLabel: string
  onSelect: () => void
  /**
   * shape is the mark's outline, and it is the one thing the question types disagree about at a glance: a circle says
   * one answer, a square says several. It is a prop rather than a class so the caller states the meaning.
   */
  shape?: 'circle' | 'square'
  /**
   * verdict is how the row is drawn once the answer has been checked. It outranks the practice tint: after a check,
   * "what the reader picked" is only interesting as right or wrong, and the colour has to say which.
   */
  verdict?: 'correct' | 'wrong' | 'missing' | null
  /**
   * hitArea is where a press selects the option. 'mark' keeps the row free for the caret, which is what an option with
   * prose in it needs; 'row' makes the whole line the target, which suits an option whose text is one word.
   */
  hitArea?: 'mark' | 'row'
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'my-1 flex items-center gap-2 rounded-md border px-2 py-1.5 transition-colors',
        // The verdict tones are the answer, so they are stated in one place: green is what the question counts as
        // correct, red is a pick that is not, amber is a correct option the reader did not pick.
        verdict === 'correct' && 'border-emerald-500/60 bg-emerald-500/10',
        verdict === 'wrong' && 'border-destructive/60 bg-destructive/10',
        verdict === 'missing' && 'border-amber-500/60 bg-amber-500/10',
        !verdict && (selected ? 'border-primary/60 bg-primary/5' : 'border-border'),
        hitArea === 'row' && 'cursor-pointer',
      )}
      // A row that answers the press keeps the caret out of its own content: the line is the control.
      onMouseDown={hitArea === 'row' ? (event) => event.preventDefault() : undefined}
      onClick={hitArea === 'row' ? onSelect : undefined}
    >
      <button
        type="button"
        contentEditable={false}
        aria-label={selectLabel}
        aria-pressed={selected}
        // The letter is a picture of the mark when the row itself is the control.
        tabIndex={hitArea === 'row' ? -1 : undefined}
        className={cn(
          'flex size-5 shrink-0 items-center justify-center border text-[0.7rem] font-medium',
          shape === 'square' ? 'rounded-[3px]' : 'rounded-full',
          selected
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-input text-muted-foreground',
        )}
        // Without this the caret would move into the option instead of the letter answering the press.
        onMouseDown={(event) => event.preventDefault()}
        onClick={hitArea === 'row' ? undefined : onSelect}
      >
        {label}
      </button>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

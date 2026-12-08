import { CheckIcon, CopyIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'

/**
 * CopyButton copies a string and turns into a tick while it does.
 *
 * It exists as one component rather than a pattern repeated at each call site: the clipboard answer has to look the
 * same in the board header, in a table row and anywhere else an id is offered.
 */
export function CopyButton({
  value,
  label,
  className,
}: {
  value: string
  /** label is both the accessible name and the tooltip: the two must not drift apart. */
  label: string
  className?: string
}) {
  const { copied, copy } = useCopyToClipboard()

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            className={className}
            onClick={() => void copy(value)}
          />
        }
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

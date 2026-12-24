import {
  ArrowLeftRightIcon,
  ArrowRightLeftIcon,
  LayoutGridIcon,
  RotateCcwIcon,
  ShuffleIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { SwitchMode } from '@/features/board/models/board'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// switchModes is the order the mode toggles print in, paired with the icon that names the behaviour.
const switchModes = [
  { value: 'arrow-left-right', Icon: ArrowLeftRightIcon, label: 'arrowLeftRight' },
  { value: 'arrow-right-left', Icon: ArrowRightLeftIcon, label: 'arrowRightLeft' },
  { value: 'rotate-ccw', Icon: RotateCcwIcon, label: 'rotateCcw' },
  { value: 'shuffle', Icon: ShuffleIcon, label: 'shuffle' },
] as const

// QuestionNavigator is the question grid behind the footer's index control: a header with the current position, a
// scrollable body of numbered cells at most seven across, and a footer carrying the paging mode toggles.
export function QuestionNavigator({
  index,
  total,
  onSelect,
  mode,
  onModeChange,
}: {
  index: number
  total: number
  onSelect: (index: number) => void
  mode: SwitchMode
  onModeChange: (mode: SwitchMode) => void
}) {
  const text = useText()
  const messages = text.board
  const [open, setOpen] = useState(false)
  const current = total === 0 ? 0 : Math.min(index + 1, total)
  const columns = Math.min(7, Math.max(total, 1))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={messages.pagination.list}
            disabled={total === 0}
          />
        }
      >
        <LayoutGridIcon />
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-fit gap-0 overflow-hidden p-0">
        <header className="flex h-8 w-full shrink-0 items-center justify-center px-3 text-xs font-medium tabular-nums">
          {messages.pagination.position(current, total)}
        </header>
        <Separator />
        <div className="max-h-56 overflow-y-auto p-2">
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${columns}, 1.75rem)` }}
          >
            {Array.from({ length: total }, (_, item) => {
              const active = item === index
              return (
                <button
                  key={item}
                  type="button"
                  aria-label={messages.pagination.position(item + 1, total)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-md text-xs tabular-nums transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
                    active && 'bg-accent font-medium text-accent-foreground',
                  )}
                  onClick={() => {
                    onSelect(item)
                    setOpen(false)
                  }}
                >
                  {item + 1}
                </button>
              )
            })}
          </div>
        </div>
        <Separator />
        <footer className="flex h-8 w-full shrink-0 items-center justify-center px-2">
          <ToggleGroup
            spacing={1}
            size="sm"
            value={[mode]}
            onValueChange={(next) => {
              if (next[0]) {
                onModeChange(next[0] as SwitchMode)
              }
            }}
          >
            {switchModes.map(({ value, Icon, label }) => (
              <Tooltip key={value}>
                <TooltipTrigger
                  render={<ToggleGroupItem value={value} aria-label={messages.modes[label]} />}
                >
                  <Icon />
                </TooltipTrigger>
                <TooltipContent side="top">{messages.modes[label]}</TooltipContent>
              </Tooltip>
            ))}
          </ToggleGroup>
        </footer>
      </PopoverContent>
    </Popover>
  )
}

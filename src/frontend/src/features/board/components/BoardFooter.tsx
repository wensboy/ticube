import {
  ArrowLeftRightIcon,
  ArrowRightLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PanelBottomCloseIcon,
  PanelBottomOpenIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PanelTopCloseIcon,
  PanelTopOpenIcon,
  RotateCcwIcon,
  ShuffleIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup, ButtonGroupText } from '@/components/ui/button-group'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PanelKey, PanelState, SourceOption, SwitchMode } from '@/features/board/models/board'
import { useText } from '@/locales'

// switchModes is the order the mode toggles print in, paired with the icon that names the behaviour.
const switchModes = [
  { value: 'arrow-left-right', Icon: ArrowLeftRightIcon, label: 'arrowLeftRight' },
  { value: 'arrow-right-left', Icon: ArrowRightLeftIcon, label: 'arrowRightLeft' },
  { value: 'rotate-ccw', Icon: RotateCcwIcon, label: 'rotateCcw' },
  { value: 'shuffle', Icon: ShuffleIcon, label: 'shuffle' },
] as const

// BoardFooter carries the three controls under the question: which panels are open on the left, where the question
// comes from in the middle, and how paging behaves on the right.
export function BoardFooter({
  panels,
  onTogglePanel,
  options,
  sourceValue,
  onSourceChange,
  mode,
  onModeChange,
  index,
  total,
  onStep,
}: {
  panels: PanelState
  onTogglePanel: (panel: PanelKey) => void
  options: SourceOption[]
  sourceValue: string
  onSourceChange: (value: string) => void
  mode: SwitchMode
  onModeChange: (mode: SwitchMode) => void
  index: number
  total: number
  onStep: (direction: -1 | 1) => void
}) {
  const text = useText()
  const messages = text.board
  const selected = options.find((option) => option.value === sourceValue) ?? null

  return (
    <footer className="grid h-10 shrink-0 grid-cols-3 items-center gap-4 border-t px-2">
      {/* Each button shows what it will do, so an open panel offers its close icon and the reverse. */}
      <ButtonGroup>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={messages.panels.left}
          onClick={() => onTogglePanel('left')}
        >
          {panels.left ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={messages.panels.up}
          onClick={() => onTogglePanel('up')}
        >
          {panels.up ? <PanelTopCloseIcon /> : <PanelTopOpenIcon />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={messages.panels.bottom}
          onClick={() => onTogglePanel('bottom')}
        >
          {panels.bottom ? <PanelBottomCloseIcon /> : <PanelBottomOpenIcon />}
        </Button>
      </ButtonGroup>
      {/* The field keeps its own height whatever its text does: an empty input must not be able to move the bar. */}
      <div className="flex h-8 min-w-0 items-center justify-center">
        <Combobox
          items={options}
          value={selected}
          onValueChange={(next) => {
            if (next && typeof next === 'object') {
              onSourceChange((next as SourceOption).value)
            }
          }}
        >
          <ComboboxInput
            placeholder={messages.sourceSearch}
            aria-label={messages.sourceSearch}
            className="w-64 max-w-full"
          />
          {/* The field sits on the bottom edge, so the popup opens upward: flipped downward it would have almost no
              room, and a popup that keeps collapsing on itself is what made the bar flicker while the input was
              being cleared. It still never takes more than half the window. */}
          <ComboboxContent side="top" className="max-h-[50svh]">
            <ComboboxEmpty>{messages.sourceEmpty}</ComboboxEmpty>
            <ComboboxList className="max-h-[50svh]">
              {(option: SourceOption) => (
                <ComboboxItem key={option.value} value={option}>
                  <div className="flex min-w-0 flex-col">
                    <span className="min-w-0 truncate">{option.label}</span>
                    <span className="min-w-0 truncate text-xs text-muted-foreground">
                      {option.bank}
                    </span>
                  </div>
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1">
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
        <ButtonGroup>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={messages.pagination.previous}
                  onClick={() => onStep(-1)}
                  disabled={total === 0}
                />
              }
            >
              <ChevronLeftIcon />
            </TooltipTrigger>
            <TooltipContent side="top">{messages.pagination.previous}</TooltipContent>
          </Tooltip>
          {/* Only the current number is printed; the pair lives in the tooltip so the control keeps one width. */}
          <Tooltip>
            <TooltipTrigger
              render={<ButtonGroupText className="px-2 text-xs tabular-nums" />}
            >
              {Math.min(index + 1, total)}
            </TooltipTrigger>
            <TooltipContent side="top">
              {messages.pagination.position(Math.min(index + 1, total), total)}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={messages.pagination.next}
                  onClick={() => onStep(1)}
                  disabled={total === 0}
                />
              }
            >
              <ChevronRightIcon />
            </TooltipTrigger>
            <TooltipContent side="top">{messages.pagination.next}</TooltipContent>
          </Tooltip>
        </ButtonGroup>
      </div>
    </footer>
  )
}

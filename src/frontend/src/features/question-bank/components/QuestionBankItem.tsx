import { MoreHorizontalIcon, PinIcon, RefreshCwIcon, ShieldCheckIcon, Trash2Icon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useHorizontalWheelScroll } from '@/features/question-bank/hooks/useHorizontalWheelScroll'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// QuestionBankItem is one fixed height row of the control panel: name and actions on top, the summary clamped to
// two lines under it, and the tags on a strip that scrolls sideways when they outgrow the width.
export function QuestionBankItem({
  bank,
  active,
  onSelect,
}: {
  bank: QuestionBank
  active: boolean
  onSelect: (key: string) => void
}) {
  const text = useText()
  const messages = text.questionBank
  const remove = useQuestionBankStore((state) => state.remove)
  const togglePin = useQuestionBankStore((state) => state.togglePin)
  const syncBank = useQuestionBankStore((state) => state.syncBank)
  const verifyBank = useQuestionBankStore((state) => state.verifyBank)
  const tagStripRef = useHorizontalWheelScroll<HTMLDivElement>()

  return (
    <div
      role="option"
      aria-selected={active}
      tabIndex={0}
      onClick={() => onSelect(bank.key)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(bank.key)
        }
      }}
      className={cn(
        'flex h-28 shrink-0 cursor-pointer flex-col gap-1.5 border-b px-3 py-2.5 outline-none transition-colors',
        'hover:bg-muted/50 focus-visible:bg-muted/50',
        active && 'bg-muted',
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {/* The name is the one line that must not wrap, so a long one clips and the tooltip carries the rest. */}
        <Tooltip>
          <TooltipTrigger
            render={<span className="min-w-0 flex-1 truncate text-left text-sm font-medium" />}
          >
            {bank.name}
          </TooltipTrigger>
          <TooltipContent>{bank.name}</TooltipContent>
        </Tooltip>
        {/* The actions sit inside the row, so their clicks stop here instead of opening the bank as well. */}
        <div
          className="flex shrink-0 items-center gap-1"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {/* The marker sits just left of the menu button, at the same size as the menu icons, so a pinned row is
              readable without opening anything. */}
          {bank.pinnedAt ? (
            <PinIcon
              role="img"
              aria-label={messages.pinnedLabel}
              className="size-4 shrink-0 text-blue-500"
            />
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon-sm" aria-label={messages.itemActions} />}
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuCheckboxItem
                  closeOnClick
                  checked={Boolean(bank.pinnedAt)}
                  onCheckedChange={() => void togglePin(bank.key)}
                >
                  <PinIcon />
                  {messages.actionPin}
                </DropdownMenuCheckboxItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => void syncBank(bank.key)}>
                  <RefreshCwIcon />
                  {messages.actionSync}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void verifyBank(bank.key)}>
                  <ShieldCheckIcon />
                  {messages.actionVerify}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem variant="destructive" onClick={() => void remove(bank.key)}>
                  <Trash2Icon />
                  {messages.actionDelete}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <Tooltip>
        <TooltipTrigger
          render={
            <p className="line-clamp-2 min-w-0 text-left text-xs text-muted-foreground" />
          }
        >
          {bank.description}
        </TooltipTrigger>
        <TooltipContent>{bank.description}</TooltipContent>
      </Tooltip>
      <div
        ref={tagStripRef}
        className="-mx-1 mt-auto flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {bank.tags.map((tag) => (
          <Badge key={tag} variant="secondary">
            {tag}
          </Badge>
        ))}
      </div>
    </div>
  )
}

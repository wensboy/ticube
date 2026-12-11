import {
  BookmarkIcon,
  CircleCheckIcon,
  CircleFadingCheckIcon,
  FlagIcon,
  LightbulbIcon,
  RotateCcwIcon,
} from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { BoardMark } from '@/features/board/models/board'
import type { BoardQuestion } from '@/features/board/models/question'
import { useText } from '@/locales'

// BoardHeader prints the question identity on the left and the controls that act on it on the right. The single
// press buttons sit in one group; the two independent toggles sit in their own at the far edge.
export function BoardHeader({
  question,
  marks,
  onMarksChange,
  onReset,
  onVerify,
  canVerify,
  verified,
}: {
  question: BoardQuestion
  marks: BoardMark[]
  onMarksChange: (marks: BoardMark[]) => void
  /** onReset drops the edits made on this question and puts the fixture text back. */
  onReset: () => void
  /**
   * onVerify checks the answer the first time, and shows or hides it afterwards. A second check would only compare the
   * reader with a key they have already seen, so the button changes job rather than repeating itself.
   */
  onVerify: () => void
  canVerify: boolean
  /**
   * verified says which document the answer area is drawn from: the checked one, or the reader's own. The icon states
   * it, because that is the whole difference the button makes.
   */
  verified: boolean
}) {
  const text = useText()
  const messages = text.board

  return (
    <header className="grid h-10 shrink-0 grid-cols-2 items-center gap-4 border-b px-2">
      {/* The identity gives way first: a long id clips and the tooltip carries it in full. */}
      <Tooltip>
        <TooltipTrigger
          render={<span className="min-w-0 truncate font-mono text-xs text-muted-foreground" />}
        >
          {question.id}
        </TooltipTrigger>
        <TooltipContent>{question.id}</TooltipContent>
      </Tooltip>
      <div className="flex min-w-0 items-center justify-end gap-1">
        <ButtonGroup>
          <CopyButton value={question.id} label={messages.actions.copy} />
          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="ghost" size="icon-sm" aria-label={messages.actions.hint} />
              }
            >
              <LightbulbIcon />
            </TooltipTrigger>
            <TooltipContent side="top">{messages.actions.hint}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={messages.actions.reset}
                  onClick={onReset}
                />
              }
            >
              <RotateCcwIcon />
            </TooltipTrigger>
            <TooltipContent side="top">{messages.actions.reset}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={verified ? messages.actions.verified : messages.actions.verify}
                  aria-pressed={verified}
                  disabled={!canVerify}
                  onClick={onVerify}
                />
              }
            >
              {verified ? <CircleCheckIcon /> : <CircleFadingCheckIcon />}
            </TooltipTrigger>
            <TooltipContent side="top">
              {verified ? messages.actions.verified : messages.actions.verify}
            </TooltipContent>
          </Tooltip>
        </ButtonGroup>
        <ToggleGroup
          multiple
          spacing={1}
          size="sm"
          value={marks}
          onValueChange={(next) => onMarksChange(next as BoardMark[])}
        >
          {/* A pressed toggle fills its glyph: lucide draws with a stroke, so passing the fill through turns the
              outline into the solid mark the footer already uses for an open panel. */}
          <Tooltip>
            <TooltipTrigger
              render={<ToggleGroupItem value="collection" aria-label={messages.actions.collection} />}
            >
              <BookmarkIcon className={marks.includes('collection') ? 'fill-current' : undefined} />
            </TooltipTrigger>
            <TooltipContent side="top">{messages.actions.collection}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={<ToggleGroupItem value="mark" aria-label={messages.actions.mark} />}
            >
              <FlagIcon className={marks.includes('mark') ? 'fill-current' : undefined} />
            </TooltipTrigger>
            <TooltipContent side="top">{messages.actions.mark}</TooltipContent>
          </Tooltip>
        </ToggleGroup>
      </div>
    </header>
  )
}

import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { CheckIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// booleanAnswers is the pair a judgement question can take. The values are the stored ones; the labels come from the
// dictionary, because "true" and "false" are words the reader sees.
const booleanAnswers = [
  { value: 'true', Icon: CheckIcon, label: 'booleanTrue' },
  { value: 'false', Icon: XIcon, label: 'booleanFalse' },
] as const

/**
 * JudgementChoiceView draws a judgement question: two answers, one of which is chosen.
 *
 * The node is an atom - it holds no prose, so it needs no contentDOM and no node view content. Everything the reader
 * can do here is the choice itself.
 *
 * Each answer takes a row of its own, the same way an option does, so the three question types read alike in the
 * panel.
 */
export function JudgementChoiceView({ node, updateAttributes }: NodeViewProps) {
  const text = useText()
  const messages = text.editor
  const answer = node.attrs.answer as string | null

  return (
    <NodeViewWrapper className="flex flex-col">
      {booleanAnswers.map(({ value, Icon, label }) => (
        <button
          key={value}
          type="button"
          contentEditable={false}
          aria-pressed={answer === value}
          className={cn(
            'my-1 flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm transition-colors',
            answer === value
              ? 'border-primary/60 bg-primary/5'
              : 'border-border hover:bg-accent',
          )}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => updateAttributes({ answer: answer === value ? null : value })}
        >
          <span
            className={cn(
              'flex size-5 shrink-0 items-center justify-center rounded-full border',
              answer === value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-input text-muted-foreground',
            )}
          >
            <Icon className="size-3" />
          </span>
          {messages[label]}
        </button>
      ))}
    </NodeViewWrapper>
  )
}

import { useEditorState } from '@tiptap/react'
import type { Editor } from '@tiptap/react'
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  Heading5Icon,
  Heading6Icon,
  RemoveFormattingIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// Sizes come in two units because the two mean different things: px is an absolute step in this interface, rem is a
// step relative to the reader's own base size. Each unit therefore carries its own ladder - a rem list of 12/14/16
// would be twelve times the page, which is not a font size at all.
const sizeUnits = [
  { unit: 'px', values: ['12', '14', '16', '18', '24'] },
  { unit: 'rem', values: ['0.75', '0.875', '1', '1.125', '1.5'] },
] as const

/** parseSize splits a stored value into its number and its unit. */
function parseSize(value: string): { size: string; unit: string } {
  const match = /^([\d.]+)(px|rem)$/.exec(value)
  return match ? { size: match[1], unit: match[2] } : { size: '16', unit: 'px' }
}

/** nearestSize picks the entry of a unit's ladder closest to a number, so switching units never invents a value. */
function nearestSize(values: readonly string[], target: number): string {
  return values.reduce((best, current) =>
    Math.abs(Number(current) - target) < Math.abs(Number(best) - target) ? current : best,
  )
}

// The six levels each have their own glyph, so the bar shows which one the caret is in without printing a number.
const headings = [
  { level: 1, Icon: Heading1Icon },
  { level: 2, Icon: Heading2Icon },
  { level: 3, Icon: Heading3Icon },
  { level: 4, Icon: Heading4Icon },
  { level: 5, Icon: Heading5Icon },
  { level: 6, Icon: Heading6Icon },
] as const

const alignments = [
  { value: 'left', Icon: AlignLeftIcon, label: 'alignLeft' },
  { value: 'center', Icon: AlignCenterIcon, label: 'alignCenter' },
  { value: 'right', Icon: AlignRightIcon, label: 'alignRight' },
  { value: 'justify', Icon: AlignJustifyIcon, label: 'alignJustify' },
] as const

/**
 * AnswerToolbar is the one row of controls a writing area carries: heading level, plain text, size, a link, and the
 * alignment of the block.
 *
 * It is a bar, not a menu: it stays on screen while the answer is written, so each control is a single press away.
 * Every control refuses the mousedown that would move focus, because what it applies belongs to the selection the
 * writer already has.
 *
 * Colour is deliberately absent. A pen changes colour once in a while, so it belongs in the slash menu where the rest
 * of the one-off insertions live; the bar holds the things a writer reaches for repeatedly within a sentence.
 */
export function AnswerToolbar({ editor, className }: { editor: Editor; className?: string }) {
  const text = useText()
  const messages = text.editor

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      heading: Number(current.getAttributes('heading').level ?? 0),
      fontSize: String(current.getAttributes('textStyle').fontSize ?? '16px'),
      align: String(current.getAttributes('paragraph').textAlign ?? 'left'),
      // A block can also be a heading; the alignment lives on whichever one holds the caret.
      alignHeading: String(current.getAttributes('heading').textAlign ?? ''),
    }),
  })

  const alignment = state.alignHeading || state.align
  const { size, unit } = parseSize(state.fontSize)
  const values = sizeUnits.find((option) => option.unit === unit)?.values ?? sizeUnits[0].values

  return (
    <div
      className={cn(
        // The bar is a row of the panel, above the scrolling body: it needs no sticky and no stacking order, because
        // nothing can scroll over it.
        'flex h-8 shrink-0 items-center gap-1 border-y border-border bg-muted/30 px-2',
        className,
      )}
      // The bar is furniture: it sits inside a content node view, so without this the editing surface treats it as
      // text - a press at the start of the line could take it away, and a caret could land between its buttons.
      contentEditable={false}
    >
      {/* Heading and remove formatting are one choice, not two toggles: the caret sits in a heading or in a plain
          paragraph, and the pressed state says which. */}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant={state.heading ? 'secondary' : 'ghost'}
              size="icon-xs"
              aria-label={messages.headingTool}
              aria-pressed={Boolean(state.heading)}
              onMouseDown={(event) => event.preventDefault()}
            />
          }
        >
          {(() => {
            const current = headings.find((heading) => heading.level === state.heading)
            const Icon = current?.Icon ?? Heading1Icon
            return <Icon />
          })()}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {headings.map(({ level, Icon }) => (
            <DropdownMenuItem
              key={level}
              onClick={() => editor.chain().focus().setHeading({ level }).run()}
            >
              <Icon />
              <span className="font-mono text-xs">H{level}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* 正文 strips every mark and turns the block back into a paragraph: the state a writer wants when a paste
          arrived dressed in someone else's formatting. It is the other half of the heading choice. */}
      <Button
        variant={state.heading ? 'ghost' : 'secondary'}
        size="icon-xs"
        aria-label={messages.paragraphTool}
        aria-pressed={!state.heading}
        onMouseDown={(event) => event.preventDefault()}
        // setParagraph is the direct statement of what the button means. clearNodes decides the target type from the
        // schema's default for the parent, which is not always the paragraph the reader is asking for.
        onClick={() => editor.chain().focus().unsetAllMarks().setParagraph().run()}
      >
        <RemoveFormattingIcon />
      </Button>

      <Divider />

      {/* Two dropdowns rather than one anchored select: the number and the unit are separate choices, and pairing them
          in one list would offer 24rem next to 24px. */}
      <ButtonGroup>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                aria-label={messages.fontSizeTool}
                className="h-6 rounded-r-none px-1.5 text-xs leading-none tabular-nums"
                onMouseDown={(event) => event.preventDefault()}
              />
            }
          >
            {size}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {values.map((value) => (
              <DropdownMenuItem
                key={value}
                onClick={() => editor.chain().focus().setFontSize(`${value}${unit}`).run()}
              >
                <span className="text-xs tabular-nums">{value}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                aria-label={messages.fontSizeUnit}
                className="h-6 rounded-l-none px-1 text-xs leading-none text-muted-foreground"
                onMouseDown={(event) => event.preventDefault()}
              />
            }
          >
            {unit}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {sizeUnits.map((option) => (
              <DropdownMenuItem
                key={option.unit}
                onClick={() => {
                  // px and rem are 16 apart in scale; convert so the text keeps its size when the unit changes.
                  const px = unit === 'px' ? Number(size) : Number(size) * 16
                  const target = option.unit === 'px' ? px : px / 16
                  const next = nearestSize(option.values, target)
                  editor.chain().focus().setFontSize(`${next}${option.unit}`).run()
                }}
              >
                {option.unit}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </ButtonGroup>

      <Divider />

      {alignments.map(({ value, Icon, label }) => (
        <Button
          key={value}
          variant={alignment === value ? 'secondary' : 'ghost'}
          size="icon-xs"
          aria-label={messages[label]}
          aria-pressed={alignment === value}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.chain().focus().setTextAlign(value).run()}
        >
          <Icon />
        </Button>
      ))}
    </div>
  )
}

// Divider is the hairline between groups of controls.
function Divider() {
  return <span className="mx-0.5 h-4 w-px shrink-0 bg-border" aria-hidden="true" />
}

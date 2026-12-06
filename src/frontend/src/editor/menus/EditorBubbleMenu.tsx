import {
  BanIcon,
  BoldIcon,
  HighlighterIcon,
  ItalicIcon,
  StrikethroughIcon,
  UnderlineIcon,
} from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useEditorState } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import type { Editor } from '@tiptap/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// highlightColors is the palette the highlighter offers. They are the only colours a marked passage may take, so the
// list is fixed here rather than a free colour picker: a note is read at a glance, and a rainbow of custom values
// would stop that working.
// The values carry alpha on purpose: a mark sits behind the words it marks, so an opaque fill turns a comparison
// between two passages into a fight between two colour blocks, and light text on a saturated fill disappears.
const highlightColors = [
  { key: 'yellow', value: 'rgba(250, 204, 21, 0.35)' },
  { key: 'green', value: 'rgba(74, 222, 128, 0.32)' },
  { key: 'blue', value: 'rgba(96, 165, 250, 0.32)' },
  { key: 'pink', value: 'rgba(244, 114, 182, 0.3)' },
  { key: 'orange', value: 'rgba(251, 146, 60, 0.32)' },
] as const

/**
 * selectionHasMark answers whether every character of the selection carries the mark.
 *
 * `editor.isActive` reads the marks at the caret, and ProseMirror's own `rangeHasMark` answers "at least one", so
 * neither can tell a half underlined selection from a fully underlined one. Walking the text nodes is the only test
 * that answers "all of it", which is the state a toggle should report: pressed means there is nothing left to add.
 */
function selectionHasMark(editor: Editor, markName: string): boolean {
  const { from, to, empty } = editor.state.selection
  if (empty) {
    return editor.isActive(markName)
  }
  const type = editor.schema.marks[markName]
  if (!type) {
    return false
  }
  let sawText = false
  let covered = true
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) {
      return
    }
    // A text node can hang over either end of the selection; only the part inside it is being judged.
    if (Math.min(pos + node.nodeSize, to) <= Math.max(pos, from)) {
      return
    }
    sawText = true
    if (!type.isInSet(node.marks)) {
      covered = false
    }
  })
  return sawText && covered
}

/**
 * EditorBubbleMenu is the selection menu every area shares: the marks that apply to any prose, then whatever the
 * area injects.
 *
 * The highlighter carries its colour palette inline, revealed to the right of the button on hover or focus. A popup
 * would have to be anchored to the bubble, and the bubble is removed from the DOM the moment the editor loses focus -
 * which is exactly when the popup would be closing. Keeping the palette in the bubble's own subtree removes the
 * question: there is no second layer to position, and nothing outlives the bar it belongs to.
 */
export function EditorBubbleMenu({
  editor,
  actions,
}: {
  editor: Editor
  /** actions are the area specific entries, appended after the shared marks. */
  actions?: ReactNode
}) {
  const text = useText()
  const messages = text.editor
  // The colour the highlighter applies on a plain click. Picking from the palette rewrites it, so the next click
  // repeats the last choice instead of always starting from yellow.
  const [color, setColor] = useState<string>(highlightColors[0].value)

  const paletteHost = useRef<HTMLDivElement>(null)
  const paletteRef = useRef<HTMLDivElement>(null)
  const [paletteShift, setPaletteShift] = useState(0)
  const [paletteBelow, setPaletteBelow] = useState(false)

  // The palette is centred on the highlighter, which near a window edge would push half of it outside. Measuring on
  // open - the box is laid out even while transparent - gives the amount to shift it back in, and flips it under the
  // bar when there is no room above.
  const fitPalette = () => {
    const host = paletteHost.current
    const palette = paletteRef.current
    if (!host || !palette) {
      return
    }
    const margin = 8
    const hostBox = host.getBoundingClientRect()
    const width = palette.offsetWidth
    const height = palette.offsetHeight
    const centered = hostBox.left + hostBox.width / 2 - width / 2
    const clamped = Math.min(Math.max(centered, margin), Math.max(margin, window.innerWidth - width - margin))
    setPaletteShift(clamped - centered)
    setPaletteBelow(hostBox.top - height < margin)
  }

  // Subscribing through the hook is what makes the pressed states follow the selection: the component would
  // otherwise only re-render when its parent did.
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      return {
        bold: selectionHasMark(current, 'bold'),
        italic: selectionHasMark(current, 'italic'),
        underline: selectionHasMark(current, 'underline'),
        strike: selectionHasMark(current, 'strike'),
        highlight: selectionHasMark(current, 'highlight'),
        // The swatch follows the same rule: a passage marked with two colours has no single colour to show.
        highlightColor: selectionHasMark(current, 'highlight')
          ? current.getAttributes('highlight').color
          : undefined,
      }
    },
  })

  const marks = [
    {
      key: 'bold',
      label: messages.bold,
      icon: <BoldIcon />,
      active: state.bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      key: 'italic',
      label: messages.italic,
      icon: <ItalicIcon />,
      active: state.italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      key: 'underline',
      label: messages.underline,
      icon: <UnderlineIcon />,
      active: state.underline,
      run: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      key: 'strike',
      label: messages.strike,
      icon: <StrikethroughIcon />,
      active: state.strike,
      run: () => editor.chain().focus().toggleStrike().run(),
    },
  ]

  return (
    <BubbleMenu
      editor={editor}
      // BubbleMenu only renders while the editor has focus, so a selection made then scrolled away does not leave a
      // bar floating over the page.
      className="flex items-center gap-1 rounded-lg border bg-popover p-1 shadow-md"
    >
      {marks.map((mark) => (
        <Button
          key={mark.key}
          type="button"
          variant={mark.active ? 'secondary' : 'ghost'}
          size="icon-sm"
          aria-label={mark.label}
          aria-pressed={mark.active}
          onMouseDown={(event) => event.preventDefault()}
          onClick={mark.run}
        >
          {mark.icon}
        </Button>
      ))}
      {/* The palette hangs off the highlighter and unfolds on hover or keyboard focus. It is a child of the bar, not
          a popup: no portal and no positioner, so there is no anchor that can be lost when the bar is removed. */}
      <div
        ref={paletteHost}
        className="group relative flex items-center"
        onMouseEnter={fitPalette}
        onFocus={fitPalette}
      >
        <Button
          type="button"
          variant={state.highlight ? 'secondary' : 'ghost'}
          size="icon-sm"
          aria-label={messages.highlight}
          aria-pressed={state.highlight}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const chain = editor.chain().focus()
            if (state.highlight) {
              chain.unsetHighlight().run()
            } else {
              chain.setHighlight({ color }).run()
            }
          }}
        >
          <HighlighterIcon />
        </Button>
        {/* opacity rather than visibility: a hidden box cannot take focus, and the palette has to be reachable by
            keyboard. pb-1 is the bridge that keeps the pointer inside while it travels up to the swatches. */}
        <div
          ref={paletteRef}
          className={cn(
            'pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100',
            // The bridge padding sits on the side the palette opens from, so the pointer has a path between the two.
            paletteBelow ? 'top-full pt-1' : 'bottom-full pb-1',
          )}
          style={{ marginLeft: paletteShift }}
        >
          <div className="flex items-center gap-1.5 rounded-lg border bg-popover p-2 shadow-md">
            {highlightColors.map((swatch) => (
              <button
                key={swatch.key}
                type="button"
                aria-label={swatch.key}
                aria-pressed={state.highlightColor === swatch.value}
                className={cn(
                  'size-5 rounded-md border transition-transform',
                  state.highlightColor === swatch.value
                    ? 'border-foreground ring-1 ring-foreground'
                    : 'border-border hover:scale-110',
                )}
                style={{ backgroundColor: swatch.value }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  // Picking a colour also arms the highlighter with it, so the next plain click repeats the choice.
                  setColor(swatch.value)
                  editor.chain().focus().setHighlight({ color: swatch.value }).run()
                }}
              />
            ))}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={messages.highlightClear}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().unsetHighlight().run()}
            >
              <BanIcon />
            </Button>
          </div>
        </div>
      </div>
      {actions ? (
        <>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
          {actions}
        </>
      ) : null}
    </BubbleMenu>
  )
}

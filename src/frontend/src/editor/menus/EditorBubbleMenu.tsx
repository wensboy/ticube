import {
  BanIcon,
  BoldIcon,
  HighlighterIcon,
  ItalicIcon,
  LinkIcon,
  StrikethroughIcon,
  UnderlineIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { useEditorState } from '@tiptap/react'
import { NodeSelection } from '@tiptap/pm/state'
import { BubbleMenu } from '@tiptap/react/menus'
import type { Editor } from '@tiptap/react'
import type { EditorState } from '@tiptap/pm/state'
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

// textColors are solid, unlike the highlights: this one paints the words, so it has to stay legible on its own.
const textColors = [
  { key: 'red', value: '#ef4444' },
  { key: 'amber', value: '#f59e0b' },
  { key: 'green', value: '#22c55e' },
  { key: 'blue', value: '#3b82f6' },
  { key: 'violet', value: '#8b5cf6' },
] as const

/**
 * selectionColor answers the colour of every character in the selection, or nothing.
 *
 * The text colour rides on the textStyle mark, which font size also uses, so the mark being present is not enough: the
 * colour attribute has to be there on all of it. Half a coloured selection is not "coloured", exactly like half an
 * underlined one is not "underlined".
 */
function selectionColor(editor: Editor): string {
  const { from, to, empty } = editor.state.selection
  const type = editor.schema.marks.textStyle
  if (!type) {
    return ''
  }
  if (empty) {
    return String(editor.getAttributes('textStyle').color ?? '')
  }
  let sawText = false
  let covered = true
  let color = ''
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) {
      return
    }
    if (Math.min(pos + node.nodeSize, to) <= Math.max(pos, from)) {
      return
    }
    sawText = true
    const mark = type.isInSet(node.marks)
    const value = String(mark?.attrs.color ?? '')
    if (!value) {
      covered = false
      return
    }
    if (color && color !== value) {
      covered = false
      return
    }
    color = value
  })
  return sawText && covered ? color : ''
}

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
 * ColorFlyout is one colour control of the bar: a button, and a palette that unfolds above it on hover or focus.
 *
 * The palette is a child of the bubble rather than a popup. A popup would have to be anchored to the bubble, and the
 * bubble is removed from the DOM the moment the editor loses focus - which is exactly when the popup would be closing.
 * Keeping the palette in the same subtree removes the question: there is no second layer to position, and nothing
 * outlives the bar it belongs to.
 */
function ColorFlyout({
  label,
  active,
  trigger,
  colors,
  activeColor,
  onPick,
  onClear,
  onToggle,
  clearLabel,
  round,
}: {
  label: string
  active: boolean
  trigger: ReactNode
  colors: readonly { key: string; value: string }[]
  activeColor?: string
  onPick: (value: string) => void
  onClear: () => void
  /** onToggle is what a press on the button itself does: apply the armed colour, or take the paint off. */
  onToggle: () => void
  clearLabel: string
  /** round marks the text colour swatches, which are paints rather than fills. */
  round?: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const palette = useRef<HTMLDivElement>(null)
  const [shift, setShift] = useState(0)
  const [below, setBelow] = useState(false)

  // The palette is centred on its button, which near a window edge would push half of it outside. Measuring on open -
  // the box is laid out even while transparent - gives the amount to shift it back in, and flips it under the bar when
  // there is no room above.
  const fit = () => {
    const hostElement = host.current
    const paletteElement = palette.current
    if (!hostElement || !paletteElement) {
      return
    }
    const margin = 8
    const box = hostElement.getBoundingClientRect()
    const width = paletteElement.offsetWidth
    const centered = box.left + box.width / 2 - width / 2
    const clamped = Math.min(Math.max(centered, margin), Math.max(margin, window.innerWidth - width - margin))
    setShift(clamped - centered)
    setBelow(box.top - paletteElement.offsetHeight < margin)
  }

  return (
    <div ref={host} className="group relative flex items-center" onMouseEnter={fit} onFocus={fit}>
      <Button
        type="button"
        variant={active ? 'secondary' : 'ghost'}
        size="icon-sm"
        aria-label={label}
        aria-pressed={active}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onToggle}
      >
        {trigger}
      </Button>
      {/* opacity rather than visibility: a hidden box cannot take focus, and the palette has to be reachable by
          keyboard. The bridge padding keeps the pointer inside while it travels to the swatches. */}
      <div
        ref={palette}
        className={cn(
          'pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100',
          below ? 'top-full pt-1' : 'bottom-full pb-1',
        )}
        style={{ marginLeft: shift }}
      >
        <div className="flex items-center gap-1.5 rounded-lg border bg-popover p-2 shadow-md">
          {colors.map((color) => (
            <button
              key={color.key}
              type="button"
              aria-label={color.key}
              aria-pressed={activeColor === color.value}
              className={cn(
                'size-5 border transition-transform',
                round ? 'rounded-full' : 'rounded-md',
                activeColor === color.value
                  ? 'border-foreground ring-1 ring-foreground'
                  : 'border-border hover:scale-110',
              )}
              style={{ backgroundColor: color.value }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(color.value)}
            />
          ))}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={clearLabel}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onClear}
          >
            <BanIcon />
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * EditorBubbleMenu is the selection menu every area shares: the marks that apply to any prose, the two paints, then
 * whatever the area injects.
 */
/**
 * shouldShowTextSelection decides whether the selection menu belongs on screen.
 *
 * It belongs to text. A picture, a formula and a chart are single nodes: selecting one produces a node selection,
 * which has no marks to add or remove, so a bar over it can only offer actions that do not apply. Those nodes carry
 * their own controls where they need them - the picture's alignment and zoom live in its own box.
 *
 * The rule also covers the case that used to happen with the dynamic picture: the node selection drew the picture's
 * controls and the bar at the same time, two menus for one selection.
 */
/**
 * insideUnannotatable answers whether the selection sits in a node the document marked as not to be annotated.
 *
 * A judgement option holds a bare True or False; a bar over it can only offer marks nobody wants there. The flag lives
 * on the node, so the decision belongs to the document rather than to a list of node names kept in the menu.
 */
function insideUnannotatable(state: EditorState): boolean {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).attrs.annotatable === false) {
      return true
    }
  }
  return false
}

const shouldShowTextSelection: NonNullable<ComponentProps<typeof BubbleMenu>['shouldShow']> = ({
  editor,
  element,
  view,
  state,
}) => {
  const { selection } = state
  if (selection.empty || selection instanceof NodeSelection) {
    return false
  }
  if (insideUnannotatable(state)) {
    return false
  }
  // A read-only surface never takes focus, but its text can still be selected and marked - which is the whole point of
  // an answer that is read rather than written.
  if (editor.isEditable && !view.hasFocus() && !element.contains(document.activeElement)) {
    return false
  }
  // A selection that spans nothing but node boundaries has no text to mark.
  return state.doc.textBetween(selection.from, selection.to, ' ').trim().length > 0
}

/**
 * scrollContainerOf finds the box that actually scrolls the editor.
 *
 * The bubble menu listens for scroll on the window by default, which is right for a page and wrong for a panel: the
 * answer scrolls inside its own box, the window never moves, and the bar stays behind while the text travels.
 */
function scrollContainerOf(element: HTMLElement): HTMLElement | Window {
  let node = element.parentElement
  while (node) {
    const overflow = getComputedStyle(node).overflowY
    if (overflow === 'auto' || overflow === 'scroll') {
      return node
    }
    node = node.parentElement
  }
  return window
}

/**
 * caretReference anchors the bar to the caret rather than to the selection.
 *
 * The default anchor is the selection's rectangle, which for a select-all starts at the top of the document - the bar
 * then opens screens away from where the reader is. The caret end is the position a reader connects to the bar, so the
 * bar follows it.
 *
 * The point is then clamped into the part of the surface that is visible: a select-all in a long answer puts the caret
 * at the end of the document, often far below the panel, and anchoring there would place the bar off screen.
 */
function caretReference(editor: Editor) {
  const { selection } = editor.state
  const coords = editor.view.coordsAtPos(selection.head)
  const surface = editor.view.dom.getBoundingClientRect()
  const margin = 8
  const visibleTop = Math.max(surface.top, 0) + margin
  const visibleBottom = Math.min(surface.bottom, window.innerHeight) - margin
  const visibleLeft = Math.max(surface.left, 0) + margin
  const visibleRight = Math.min(surface.right, window.innerWidth) - margin
  const top = Math.min(Math.max(coords.top, visibleTop), Math.max(visibleTop, visibleBottom))
  const left = Math.min(Math.max(coords.left, visibleLeft), Math.max(visibleLeft, visibleRight))
  const rect = new DOMRect(left, top, 0, Math.max(coords.bottom - coords.top, 1))
  return {
    getBoundingClientRect: () => rect,
    getClientRects: () => [rect],
  }
}

/**
 * selectionOutOfView answers whether the whole selection has been scrolled away from the box that shows it.
 *
 * A bar anchored to something nobody can see has nothing to point at - it either sits at a clamped edge, claiming a
 * position the text does not occupy, or floats over whatever happens to be there. Hiding it is the honest answer; the
 * selection itself is left alone, so scrolling back brings the bar back with it.
 */
function selectionOutOfView(editor: Editor): boolean {
  const { selection } = editor.state
  if (selection.empty) {
    return false
  }
  const box = scrollContainerOf(editor.view.dom)
  const visible =
    box === window
      ? { top: 0, bottom: window.innerHeight }
      : (box as HTMLElement).getBoundingClientRect()
  const start = editor.view.coordsAtPos(selection.from)
  const end = editor.view.coordsAtPos(selection.to)
  const top = Math.min(start.top, end.top)
  const bottom = Math.max(start.bottom, end.bottom)
  return bottom < visible.top || top > visible.bottom
}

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
  const [highlightColor, setHighlightColor] = useState<string>(highlightColors[0].value)
  const [textColor, setTextColor] = useState<string>(textColors[0].value)
  // Resolved after mount: the scrolling ancestor only exists once the editor is in the document.
  const [scrollTarget, setScrollTarget] = useState<HTMLElement | Window>(window)

  useEffect(() => {
    setScrollTarget(scrollContainerOf(editor.view.dom))
  }, [editor])

  // The bar leaves the DOM entirely while the selection is out of view, rather than being hidden: the positioner
  // writes its own inline visibility, and an unmounted bar cannot disagree with it.
  const [escaped, setEscaped] = useState(false)

  useEffect(() => {
    const update = () => setEscaped(selectionOutOfView(editor))
    const target = scrollTarget
    update()
    target.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    editor.on('selectionUpdate', update)
    return () => {
      target.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      editor.off('selectionUpdate', update)
    }
  }, [editor, scrollTarget])

  // Subscribing through the hook is what makes the pressed states follow the selection: the component would
  // otherwise only re-render when its parent did.
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: selectionHasMark(current, 'bold'),
      italic: selectionHasMark(current, 'italic'),
      underline: selectionHasMark(current, 'underline'),
      strike: selectionHasMark(current, 'strike'),
      highlight: selectionHasMark(current, 'highlight'),
      // The swatches follow the same rule: a passage marked with two colours has no single colour to show.
      highlightColor: selectionHasMark(current, 'highlight')
        ? String(current.getAttributes('highlight').color ?? '')
        : '',
      textColor: selectionColor(current),
      link: current.isActive('link'),
    }),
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

  if (escaped) {
    return null
  }

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={shouldShowTextSelection}
      getReferencedVirtualElement={() => caretReference(editor)}
      // The bar is mounted on the body, not inside the panel that holds the editor: the palette unfolds above the bar,
      // and a panel with overflow-hidden would cut that half off.
      appendTo={() => document.body}
      // Follow the box that scrolls the answer, not the window: the window never moves here. hide closes the bar when
      // the caret it points at has been scrolled out of that box, which is the only way it can be told apart from a
      // bar that is simply mispositioned.
      options={{ scrollTarget, hide: {} }}
      // BubbleMenu only renders while the editor has focus, so a selection made then scrolled away does not leave a
      // bar floating over the page.
      // Above the writing area's sticky bar: the two can occupy the same strip when the selection is on the first
      // line, and the menu is the one that must be on top.
      className="z-50 flex items-center gap-1 rounded-lg border bg-popover p-1 shadow-md"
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

      {/* 文本颜色: a paint on the words themselves, so it sits left of the highlighter, which paints behind them. */}
      <ColorFlyout
        label={messages.textColor}
        active={Boolean(state.textColor)}
        round
        trigger={
          <span className="flex flex-col items-center leading-none">
            <span className="text-[0.7rem] font-semibold">A</span>
            <span
              className="mt-0.5 h-0.5 w-3 rounded-full"
              style={{ backgroundColor: state.textColor || 'currentColor' }}
            />
          </span>
        }
        colors={textColors}
        activeColor={state.textColor}
        onPick={(value) => {
          setTextColor(value)
          editor.chain().focus().setColor(value).run()
        }}
        onClear={() => editor.chain().focus().unsetColor().run()}
        onToggle={() => {
          const chain = editor.chain().focus()
          if (state.textColor) {
            chain.unsetColor().run()
            return
          }
          chain.setColor(textColor).run()
        }}
        clearLabel={messages.textColorClear}
      />

      {/* A link is created here and edited below: pressing this turns the selection into a link, the link menu then
          opens with the address field ready. Two controls for one job is what the toolbar used to duplicate. */}
      <Button
        type="button"
        variant={state.link ? 'secondary' : 'ghost'}
        size="icon-sm"
        aria-label={messages.linkTool}
        aria-pressed={state.link}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (state.link) {
            editor.chain().focus().extendMarkRange('link').unsetLink().run()
            return
          }
          editor.chain().focus().extendMarkRange('link').setLink({ href: '' }).run()
        }}
      >
        <LinkIcon />
      </Button>

      <ColorFlyout
        label={messages.highlight}
        active={state.highlight}
        trigger={<HighlighterIcon />}
        colors={highlightColors}
        activeColor={state.highlightColor}
        onPick={(value) => {
          // Picking a colour also arms the highlighter with it, so the next plain press repeats the choice.
          setHighlightColor(value)
          editor.chain().focus().setHighlight({ color: value }).run()
        }}
        onClear={() => editor.chain().focus().unsetHighlight().run()}
        onToggle={() => {
          const chain = editor.chain().focus()
          if (state.highlight) {
            chain.unsetHighlight().run()
            return
          }
          chain.setHighlight({ color: highlightColor }).run()
        }}
        clearLabel={messages.highlightClear}
      />

      {actions ? (
        <>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
          {actions}
        </>
      ) : null}
    </BubbleMenu>
  )
}

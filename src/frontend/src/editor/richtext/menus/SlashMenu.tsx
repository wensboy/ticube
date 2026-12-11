import type { Editor } from '@tiptap/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { createPortal } from 'react-dom'
import { matchesCommand, type SlashCommand } from '@/editor/richtext/commands'
import type { SlashKeyBridge } from '@/editor/richtext/menus/slashExtension'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// The palette only triggers on a token that starts a word: "/" typed mid word stays literal text.
const triggerPattern = /(?:^|\s)\/([\w-]*)$/

type SlashState = {
  open: boolean
  query: string
  /** from and to bracket the typed token, deleted when a command is accepted. */
  from: number
  to: number
  /** caretLeft and the two carets bracket where the palette may anchor: below the line, or above it. */
  caretLeft: number
  caretTop: number
  caretBottom: number
}

const closed: SlashState = {
  open: false,
  query: '',
  from: 0,
  to: 0,
  caretLeft: 0,
  caretTop: 0,
  caretBottom: 0,
}

// viewportGap keeps the palette off the window edge.
const viewportGap = 8

/**
 * SlashMenu is the "/" palette: a command list filtered by what was typed after the slash and anchored at the caret.
 *
 * It owns no command of its own - the area passes the list - and no editor behaviour: keys are claimed through the
 * bridge the editor's plugin calls.
 */
export function SlashMenu({
  editor,
  bridge,
  commands,
}: {
  editor: Editor
  bridge: RefObject<SlashKeyBridge | null>
  commands: SlashCommand[]
}) {
  const text = useText()
  const messages = text.editor
  const [state, setState] = useState<SlashState>(closed)
  const [active, setActive] = useState(0)

  const filtered = useMemo(
    () => commands.filter((command) => matchesCommand(command, state.query)),
    [commands, state.query],
  )

  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const element = menuRef.current
    if (!element) {
      return
    }
    const box = element.getBoundingClientRect()
    const nextLeft = Math.max(
      viewportGap,
      Math.min(state.caretLeft, window.innerWidth - box.width - viewportGap),
    )
    const below = state.caretBottom + 4
    const fitsBelow = below + box.height + viewportGap <= window.innerHeight
    const nextTop = fitsBelow
      ? below
      : Math.max(viewportGap, state.caretTop - box.height - 4)
    setPos({ left: nextLeft, top: nextTop })
  }, [state.caretLeft, state.caretTop, state.caretBottom, state.query, filtered.length])

  // The bridge is read from a ProseMirror plugin, which never re-renders: it has to see the current values through
  // refs rather than through the closure it was created with.
  const stateRef = useRef(state)
  const filteredRef = useRef(filtered)
  const activeRef = useRef(active)
  stateRef.current = state
  filteredRef.current = filtered
  activeRef.current = active

  const close = () => {
    setState(closed)
    setActive(0)
    setPos(null)
  }

  const accept = (command: SlashCommand | undefined) => {
    const current = stateRef.current
    if (!command || !current.open) {
      return
    }
    // The token goes first, so the command runs on the paragraph the user was typing in.
    editor.chain().focus().deleteRange({ from: current.from, to: current.to }).run()
    command.run(editor)
    close()
  }

  useEffect(() => {
    const sync = () => {
      const { selection } = editor.state
      if (!selection.empty) {
        close()
        return
      }
      const { $from } = selection
      // Block position 0 is the caret's own line: the token must be in the block being typed, not in a parent.
      const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc')
      const match = triggerPattern.exec(before)
      if (!match) {
        close()
        return
      }
      const coords = editor.view.coordsAtPos($from.pos)
      setState({
        open: true,
        query: match[1],
        from: $from.pos - match[1].length - 1,
        to: $from.pos,
        caretLeft: coords.left,
        caretTop: coords.top,
        caretBottom: coords.bottom,
      })
      setActive(0)
    }

    editor.on('update', sync)
    editor.on('selectionUpdate', sync)
    return () => {
      editor.off('update', sync)
      editor.off('selectionUpdate', sync)
    }
    // close is stable enough for this wiring: it only touches setState.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  useEffect(() => {
    bridge.current = {
      isOpen: () => stateRef.current.open,
      onKey: (event) => {
        if (!stateRef.current.open) {
          return false
        }
        const items = filteredRef.current
        switch (event.key) {
          case 'ArrowDown':
            setActive((current) => (items.length === 0 ? 0 : (current + 1) % items.length))
            return true
          case 'ArrowUp':
            setActive((current) => (items.length === 0 ? 0 : (current - 1 + items.length) % items.length))
            return true
          case 'Enter':
            accept(items[activeRef.current])
            return true
          case 'Escape':
            close()
            return true
          default:
            return false
        }
      },
    }
    return () => {
      bridge.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge, editor])

  if (!state.open || filtered.length === 0) {
    return null
  }

  // The palette sits where the caret is, folds back from the right edge, and flips above the caret when the space
  // below is too small for it. The correction runs in a layout effect, so it is applied in the same frame the palette
  // first paints and never flashes at the wrong place.
  const left = pos?.left ?? Math.max(viewportGap, Math.min(state.caretLeft, window.innerWidth - 248))
  const top = pos?.top ?? state.caretBottom + 4

  return createPortal(
    <div
      ref={menuRef}
      role="listbox"
      aria-label={messages.slashLabel}
      className="fixed z-[60] flex w-60 flex-col overflow-hidden rounded-lg border bg-popover p-1 shadow-md"
      style={{ left, top }}
      // Clicking an entry must not move the caret out of the editor, or the block the command runs on is lost.
      onMouseDown={(event) => event.preventDefault()}
    >
      {filtered.map((command, index) => (
        <button
          key={command.key}
          type="button"
          role="option"
          aria-selected={index === active}
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
            index === active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50',
          )}
          onMouseEnter={() => setActive(index)}
          onClick={() => accept(command)}
        >
          <span className="text-muted-foreground">{command.icon}</span>
          <span className="min-w-0 flex-1 truncate">{command.label}</span>
        </button>
      ))}
    </div>,
    document.body,
  )
}

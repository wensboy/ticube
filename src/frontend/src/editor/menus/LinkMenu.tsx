import { getMarkRange, useEditorState } from '@tiptap/react'
import type { Editor } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { ExternalLinkIcon, TrashIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useText } from '@/locales'

const linkHighlightKey = new PluginKey('linkHighlight')

/**
 * linkHighlight marks the whole link the caret sits in.
 *
 * An underline says "this is a link" but not "this is the link you are inside", and the underline is also what tells a
 * link apart from a highlight. A background on the exact range answers both: it is the selection, and it is different
 * from the mark it decorates.
 */
function createLinkHighlight(editor: Editor) {
  return new Plugin({
    key: linkHighlightKey,
    props: {
      decorations(state) {
        const type = state.schema.marks.link
        if (!type) {
          return null
        }
        const range = getMarkRange(state.selection.$from, type)
        if (!range) {
          return null
        }
        return DecorationSet.create(state.doc, [
          Decoration.inline(range.from, range.to, { class: 'link-active' }),
        ])
      },
    },
  })
}

/**
 * LinkMenu is the small panel that appears when the caret sits inside a link.
 *
 * It reads what the document says rather than offering a generic form: a link the document placed - reference material,
 * a citation, a spec page - is part of the question, so only its address and the way to open it are shown. A link the
 * writer inserted is theirs: the address is a field they can type in, and it can be removed.
 *
 * The panel is a child of the editor wrapper and positioned from the caret's own coordinates; there is no portal, so it
 * cannot outlive the surface it belongs to.
 */
export function LinkMenu({ editor }: { editor: Editor }) {
  const text = useText()
  const messages = text.editor
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      active: current.isActive('link'),
      href: String(current.getAttributes('link').href ?? ''),
      // static links are placed by the document and are not the reader's to change.
      isStatic: Boolean(current.getAttributes('link').static),
      from: current.state.selection.from,
    }),
  })

  // The highlight follows the caret, so it is registered once per editor rather than per open panel.
  useEffect(() => {
    const plugin = createLinkHighlight(editor)
    editor.registerPlugin(plugin)
    return () => {
      editor.unregisterPlugin(linkHighlightKey)
    }
  }, [editor])

  useEffect(() => {
    if (!state.active) {
      setPosition(null)
      return
    }
    const coords = editor.view.coordsAtPos(state.from)
    setPosition({ left: coords.left, top: coords.bottom + 6 })
    // A link with no address is a link that was just made: the field is where the writer is going next.
    if (!state.href && !state.isStatic) {
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [editor, state.active, state.from, state.href])

  if (!state.active || !position) {
    return null
  }

  return (
    <div
      // A fixed layering keeps the panel above the paragraph it points at, whichever panel the editor sits in.
      className="fixed z-40 flex items-center gap-1 rounded-lg border bg-popover p-1 text-xs shadow-md"
      style={{ left: position.left, top: position.top }}
    >
      {state.isStatic ? (
        <span className="max-w-56 truncate px-1 font-mono text-muted-foreground">
          {state.href.replace(/^[a-z]+:\/\//i, '')}
        </span>
      ) : (
        // The field is the edit: it is always there, always typable, and applies on Enter or on leaving it.
        <Input
          ref={inputRef}
          key={state.href}
          defaultValue={state.href}
          aria-label={messages.linkPlaceholder}
          placeholder={messages.linkPlaceholder}
          className="h-6 w-52 text-xs"
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              const href = (event.target as HTMLInputElement).value
              editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
            }
            if (event.key === 'Escape') {
              event.currentTarget.blur()
            }
          }}
          onBlur={(event) => {
            const href = event.target.value.trim()
            if (href && href !== state.href) {
              editor.chain().extendMarkRange('link').setLink({ href }).run()
            }
          }}
        />
      )}

      <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />

      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={messages.linkOpen}
        onClick={() => window.open(state.href, '_blank', 'noopener')}
        onMouseDown={(event) => event.preventDefault()}
      >
        <ExternalLinkIcon />
      </Button>

      {state.isStatic ? null : (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={messages.linkRemove}
          onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
          onMouseDown={(event) => event.preventDefault()}
        >
          <TrashIcon />
        </Button>
      )}
    </div>
  )
}

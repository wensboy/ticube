import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { PencilIcon, Trash2Icon } from 'lucide-react'
import katex from 'katex'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// scrollContainerOf finds the box that actually scrolls the editor, matching the rule the image controls use.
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
 * MathView renders a formula and lets it be edited.
 *
 * The stored value is LaTeX and the rendered value is a string KaTeX produces, so the formula is never a picture: a
 * press turns the same node into a one line source field, and committing re-renders it in place.
 *
 * The whole node is the press target - there is no margin around the formula that selects the node instead - because a
 * press that lands on the wrapper is a press the writer meant for the formula. That press also blurs the editing
 * surface, which is what puts the selection menu away before the source field takes the caret.
 */
export function MathView({
  node,
  updateAttributes,
  editor,
  selected,
  getPos,
  deleteNode,
}: NodeViewProps) {
  const text = useText()
  const messages = text.editor
  const latex = String(node.attrs.latex ?? '')
  const [draft, setDraft] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const [controlsStyle, setControlsStyle] = useState<CSSProperties | null>(null)
  const block = node.type.name === 'blockMath'
  // A static formula is part of the material, not part of the answer: it renders and takes no press.
  const isStatic = Boolean(node.attrs.static)
  // The placeholder is fixed for each placement rather than localised: an inline formula says what it is, and a block
  // formula says what it is, in both the rendered empty state and the source field.
  const placeholder = block ? 'block formula' : 'inline formula'

  const rendered = useMemo(() => {
    if (!latex) {
      return ''
    }
    try {
      return katex.renderToString(latex, { throwOnError: false, displayMode: block })
    } catch {
      return katex.renderToString('\\text{invalid}', { throwOnError: false, displayMode: block })
    }
  }, [latex, block])

  const editing = draft !== null
  // Focusing from a layout effect is what makes the caret reliable: the field only exists after React has rendered it,
  // and waiting for paint left a frame where the click could pull focus back to the editor before the field took it.
  // The effect only runs when edit mode begins, so typing never resets the caret to the end.
  useLayoutEffect(() => {
    if (!editing) {
      return
    }
    const input = inputRef.current
    if (!input) {
      return
    }
    input.focus({ preventScroll: true })
    const end = input.value.length
    input.setSelectionRange(end, end)
  }, [editing])

  const beginEdit = () => {
    // The bubble menu hides on blur; blurring here closes it before the field takes the caret, so the two never fight
    // over the same cursor position.
    editor.view.dom.blur()
    setDraft(latex)
  }

  const commit = () => {
    if (draft !== null && draft !== latex) {
      updateAttributes({ latex: draft })
    }
    setDraft(null)
  }

  // Selecting the node is what opens the controls: a press on the formula picks it, and the edit action is what turns
  // it into the source field. The controls are portalled and positioned like the image controls, hiding when the
  // formula's anchor scrolls out of the editor's visible box.
  const selectNode = () => {
    const pos = getPos()
    if (typeof pos === 'number') {
      editor.chain().focus().setNodeSelection(pos).run()
    }
  }

  useLayoutEffect(() => {
    if (isStatic || !selected || draft !== null) {
      setControlsStyle(null)
      return
    }
    const update = () => {
      const anchor = anchorRef.current
      if (!anchor) {
        return
      }
      const box = scrollContainerOf(editor.view.dom)
      const visible =
        box === window
          ? { top: 0, bottom: window.innerHeight }
          : (box as HTMLElement).getBoundingClientRect()
      const rect = anchor.getBoundingClientRect()
      if (rect.top < visible.top || rect.top > visible.bottom) {
        setControlsStyle(null)
        return
      }
      setControlsStyle({
        top: rect.top - 4,
        left: rect.left + rect.width / 2,
        transform: 'translate(-50%, -100%)',
      })
    }
    update()
    window.addEventListener('resize', update)
    document.addEventListener('scroll', update, true)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    if (anchorRef.current) {
      observer?.observe(anchorRef.current)
    }
    return () => {
      window.removeEventListener('resize', update)
      document.removeEventListener('scroll', update, true)
      observer?.disconnect()
    }
  }, [isStatic, selected, draft, editor, block, latex])

  const controls =
    !isStatic && selected && draft === null && controlsStyle ? (
      <div
        className="fixed z-50 flex items-center gap-1 rounded-lg border bg-popover p-1 shadow-md"
        style={controlsStyle}
        // The controls live in a portal, but React still bubbles their events through the node view wrapper; stopping
        // them here keeps the click from re-selecting the node and pulling focus back out of the edit field.
        onMouseDown={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={messages.editMath}
          onMouseDown={(event) => event.preventDefault()}
          onClick={beginEdit}
        >
          <PencilIcon />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={messages.clearMath}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => deleteNode()}
        >
          <Trash2Icon />
        </Button>
      </div>
    ) : null

  return (
    <NodeViewWrapper
      className={cn(
        'my-1 rounded-md border border-transparent px-1',
        !isStatic && 'hover:border-border focus-within:border-border',
        !isStatic && selected && 'border-border',
        block ? 'block text-center' : 'inline-block align-middle',
      )}
      contentEditable={false}
      onClick={isStatic || draft !== null ? undefined : selectNode}
    >
      {controls ? createPortal(controls, document.body) : null}
      {draft === null ? (
        <span
          ref={anchorRef}
          role={isStatic ? undefined : 'button'}
          tabIndex={isStatic ? undefined : 0}
          aria-label={isStatic ? undefined : messages.editMath}
          data-drag-handle={isStatic ? undefined : ''}
          draggable={isStatic ? undefined : true}
          className={cn(
            'block rounded-sm px-0.5 outline-none',
            !isStatic && 'cursor-text',
            !latex && 'text-muted-foreground',
          )}
          onKeyDown={
            isStatic
              ? undefined
              : (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    selectNode()
                  }
                }
          }
        >
          {latex ? <span dangerouslySetInnerHTML={{ __html: rendered }} /> : placeholder}
        </span>
      ) : (
        <input
          ref={inputRef}
          value={draft}
          aria-label={messages.editMath}
          placeholder={placeholder}
          // ProseMirror puts ProseMirror-hideselection on the editor for a node selection, which makes caret-color
          // inherited as transparent; the field has to restore its own caret colour to stay visible.
          style={{ caretColor: 'currentColor' }}
          className="w-full min-w-24 rounded-sm bg-transparent px-0.5 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commit()
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              setDraft(null)
            }
          }}
          onBlur={commit}
        />
      )}
    </NodeViewWrapper>
  )
}

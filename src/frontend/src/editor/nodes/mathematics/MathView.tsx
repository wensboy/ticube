import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import katex from 'katex'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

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
export function MathView({ node, updateAttributes, editor, selected }: NodeViewProps) {
  const text = useText()
  const messages = text.editor
  const latex = String(node.attrs.latex ?? '')
  const [draft, setDraft] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const block = node.type.name === 'blockMath'
  // A static formula is part of the material, not part of the answer: it renders and takes no press.
  const isStatic = Boolean(node.attrs.static)

  const rendered = useMemo(() => {
    try {
      return katex.renderToString(latex || '\\text{…}', { throwOnError: false, displayMode: block })
    } catch {
      return katex.renderToString('\\text{invalid}', { throwOnError: false, displayMode: block })
    }
  }, [latex, block])

  // Focusing from an effect is what makes the caret reliable: the field only exists after React has rendered it, and
  // a frame scheduled from the click can run before that - which left the caret invisible whenever the editor had just
  // been blurred by something else, such as a press on a neighbouring figure.
  useEffect(() => {
    if (draft === null) {
      return
    }
    const input = inputRef.current
    input?.focus()
    input?.setSelectionRange(input.value.length, input.value.length)
  }, [draft])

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

  return (
    <NodeViewWrapper
      className={cn(
        'my-1 rounded-md border border-transparent px-1',
        !isStatic && 'hover:border-border focus-within:border-border',
        !isStatic && selected && 'border-border',
        block ? 'block text-center' : 'inline-block align-middle',
      )}
      contentEditable={false}
      // The press must not move the document selection: this node is a leaf, and a press on it means "edit me".
      onMouseDown={(event: React.MouseEvent) => event.preventDefault()}
      onClick={isStatic ? undefined : beginEdit}
    >
      {draft === null ? (
        <span
          role={isStatic ? undefined : 'button'}
          tabIndex={isStatic ? undefined : 0}
          aria-label={isStatic ? undefined : messages.editMath}
          className={cn('block rounded-sm px-0.5 outline-none', !isStatic && 'cursor-text')}
          onKeyDown={
            isStatic
              ? undefined
              : (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    beginEdit()
                  }
                }
          }
          dangerouslySetInnerHTML={{ __html: rendered }}
        />
      ) : (
        <input
          ref={inputRef}
          value={draft}
          aria-label={messages.editMath}
          placeholder={messages.mathPlaceholder}
          className="w-full min-w-24 rounded-sm bg-transparent px-0.5 font-mono text-xs outline-none"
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

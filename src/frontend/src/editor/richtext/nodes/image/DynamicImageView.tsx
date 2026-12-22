import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  StretchHorizontalIcon,
  Trash2Icon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

/** minWidth and maxWidth are the ends of the slider this control really is: 20% is the smallest a picture still reads
 * as a picture, and 100% is the column. */
const minWidth = 20
const maxWidth = 100
const step = 10

const alignments = [
  { value: 'left', Icon: AlignLeftIcon, label: 'alignLeft' },
  { value: 'center', Icon: AlignCenterIcon, label: 'alignCenter' },
  { value: 'right', Icon: AlignRightIcon, label: 'alignRight' },
  { value: 'stretch', Icon: StretchHorizontalIcon, label: 'alignStretch' },
] as const

// scrollContainerOf finds the box that actually scrolls the editor, matching the rule the selection menu uses.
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
 * DynamicImageView draws a picture the writer put there, and gives it the controls that belong to it.
 *
 * The node is selectable, so pressing it selects it and the controls appear over the picture: which side it leans to,
 * and how wide it is. Scaling is a percentage of the column, clamped to the ends of the range, so the picture never
 * grows past the column or shrinks into something unreadable - the two boundaries that make a resize feel broken.
 *
 * The picture is draggable through its handle, which is how it moves inside the document; the node itself stays a block
 * that takes its own lines and never wraps text.
 */
export function DynamicImageView({
  node,
  selected,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const text = useText()
  const messages = text.editor
  const figureRef = useRef<HTMLElement | null>(null)
  const [controlsStyle, setControlsStyle] = useState<CSSProperties | null>(null)

  const width = Number(node.attrs.width ?? 60)
  const align = String(node.attrs.align ?? 'center')
  const caption = String(node.attrs.caption ?? '')
  const captionAbove = String(node.attrs.captionPosition ?? 'below') === 'above'
  const stretch = align === 'stretch'

  // The controls are portalled to the body and positioned against the figure, so a picture at the very top of the
  // scrolling answer still shows them above the editor instead of being clipped by the scroll container or covered by
  // the answer toolbar. Like the selection menu, they hide while their anchor has scrolled out of the editor's visible
  // box and reappear as soon as the selected picture scrolls back into view.
  useLayoutEffect(() => {
    if (!selected) {
      setControlsStyle(null)
      return
    }
    const update = () => {
      const figure = figureRef.current
      if (!figure) {
        return
      }
      const box = scrollContainerOf(editor.view.dom)
      const visible =
        box === window
          ? { top: 0, bottom: window.innerHeight }
          : (box as HTMLElement).getBoundingClientRect()
      const rect = figure.getBoundingClientRect()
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
    if (figureRef.current) {
      observer?.observe(figureRef.current)
    }
    return () => {
      window.removeEventListener('resize', update)
      document.removeEventListener('scroll', update, true)
      observer?.disconnect()
    }
  }, [selected, editor, width, align, caption, captionAbove])

  const setWidth = (next: number) => {
    updateAttributes({ width: Math.min(maxWidth, Math.max(minWidth, Math.round(next))) })
  }

  const placement = stretch
    ? 'mx-auto'
    : align === 'left'
      ? 'mr-auto'
      : align === 'right'
        ? 'ml-auto'
        : 'mx-auto'

  const label = caption ? (
    <figcaption className="text-center text-xs text-muted-foreground">{caption}</figcaption>
  ) : null

  const controls =
    selected && controlsStyle ? (
      <div
        className="fixed z-50 flex items-center gap-1 rounded-lg border bg-popover p-1 shadow-md"
        style={controlsStyle}
      >
        {alignments.map(({ value, Icon, label: aria }) => (
          <Button
            key={value}
            type="button"
            variant={align === value ? 'secondary' : 'ghost'}
            size="icon-xs"
            aria-label={messages[aria]}
            aria-pressed={align === value}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => updateAttributes({ align: value })}
          >
            <Icon />
          </Button>
        ))}
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={messages.zoomOut}
          disabled={width <= minWidth}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setWidth(width - step)}
        >
          <ZoomOutIcon />
        </Button>
        {/* The number is the readout and the reset: pressing it goes back to the full column. */}
        <button
          type="button"
          className="h-6 rounded px-1 text-xs tabular-nums text-muted-foreground hover:text-foreground"
          aria-label={messages.zoomReset}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setWidth(maxWidth)}
        >
          {width}%
        </button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={messages.zoomIn}
          disabled={width >= maxWidth}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setWidth(width + step)}
        >
          <ZoomInIcon />
        </Button>
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={messages.removeImage}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => deleteNode()}
        >
          <Trash2Icon />
        </Button>
      </div>
    ) : null

  return (
    <NodeViewWrapper className="relative my-2 block" contentEditable={false}>
      {/* The controls sit over the picture while it is selected. They are portalled to the body so their layer stays
          above the answer toolbar and outside the scroll container's clipping box. */}
      {controls ? createPortal(controls, document.body) : null}

      <figure
        ref={figureRef}
        className={cn('m-0 flex flex-col gap-1 transition-[width] duration-150', placement)}
        style={{ width: `${width}%` }}
      >
        {captionAbove ? label : null}
        <img
          src={String(node.attrs.src ?? '')}
          alt={String(node.attrs.alt ?? '')}
          title={node.attrs.title ? String(node.attrs.title) : undefined}
          data-drag-handle=""
          draggable
          className="h-auto w-full max-w-full cursor-grab rounded-md border border-border active:cursor-grabbing"
        />
        {captionAbove ? null : label}
      </figure>
    </NodeViewWrapper>
  )
}

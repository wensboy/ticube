import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * ImageView draws a picture at its stored share of the column, with its caption above or below, and a press toggles it
 * between that size and the full column.
 *
 * Two placements, deliberately separate:
 *
 *   wrap   'none' means the picture is a figure of its own - a block that leans left, centre or right and takes the
 *          lines it needs. 'left' or 'right' makes it float, so the prose runs beside it.
 *   align  only applies when the picture is not floating: a floating one is placed by its side.
 *
 * They are separate because "left aligned" and "left of the text" are different requests: the first is a block that
 * starts at the left edge, the second takes half the width of every line that follows.
 *
 * The toggle is view state, not a document change: how large a reader wants a picture today is not part of the answer.
 */
export function ImageView({ node, selected }: NodeViewProps) {
  const [expanded, setExpanded] = useState(false)
  const width = Number(node.attrs.width ?? 40)
  const align = String(node.attrs.align ?? 'center')
  const wrap = String(node.attrs.wrap ?? 'none')
  const caption = String(node.attrs.caption ?? '')
  const captionAbove = String(node.attrs.captionPosition ?? 'below') === 'above'
  const floats = wrap === 'left' || wrap === 'right'
  const share = `${expanded ? 100 : width}%`

  const figure = (
    <figure
      className={cn(
        'm-0 flex flex-col gap-1 transition-[width] duration-200',
        !floats && (align === 'left' ? 'mr-auto' : align === 'right' ? 'ml-auto' : 'mx-auto'),
      )}
      style={{ width: floats ? '100%' : share }}
    >
      {captionAbove && caption ? (
        <figcaption className="text-center text-xs text-muted-foreground">{caption}</figcaption>
      ) : null}
      <img
        src={String(node.attrs.src ?? '')}
        alt={String(node.attrs.alt ?? '')}
        title={node.attrs.title ? String(node.attrs.title) : undefined}
        className={cn(
          'h-auto w-full max-w-full cursor-zoom-in rounded-md border border-border transition-[width] duration-200',
          selected && 'ring-2 ring-ring',
        )}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setExpanded((current) => !current)}
      />
      {!captionAbove && caption ? (
        <figcaption className="text-center text-xs text-muted-foreground">{caption}</figcaption>
      ) : null}
    </figure>
  )

  return (
    <NodeViewWrapper
      className={cn(
        'transition-[width] duration-200',
        // A floating picture carries the width on the wrapper, because that box is what the text wraps around. Its top
        // margin matches the paragraph's, which is what puts the first line of prose level with the top of the picture.
        floats
          ? ['my-1', wrap === 'left' ? 'float-left mr-3' : 'float-right ml-3']
          : // A figure of its own never shares a line with a float above it: it clears instead of being squeezed.
            ['my-2', 'clear-both'],
      )}
      contentEditable={false}
      style={floats ? { width: share } : undefined}
    >
      {figure}
    </NodeViewWrapper>
  )
}

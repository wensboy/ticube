import { NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * StaticImageView draws a picture whose placement is decided by the document.
 *
 * The five layouts are the ones prose actually uses: three where the figure takes lines of its own and leans left,
 * centre or right, and two where the text runs beside it. Nothing here can be rearranged by a reader - the schema says
 * where the picture goes and how wide it starts - and a press on the picture only toggles it between that width and
 * the full column, which is a reading aid rather than an edit.
 *
 * The node is not selectable on purpose. A press anywhere - the picture or its caption - must not produce a node
 * selection, because a selected block brings the selection menu with it and the menu has nothing to offer a figure
 * that is defined by its data.
 */
export function StaticImageView({ node }: NodeViewProps) {
  const [expanded, setExpanded] = useState(false)
  const width = Number(node.attrs.width ?? 40)
  const layout = String(node.attrs.layout ?? 'block-center')
  const caption = String(node.attrs.caption ?? '')
  const captionAbove = String(node.attrs.captionPosition ?? 'below') === 'above'
  const share = `${expanded ? 100 : width}%`

  // Text-left means the picture sits on the right and the prose wraps on its left, and the other way round.
  const floats = layout === 'float-left' || layout === 'float-right'
  const placement = floats
    ? layout === 'float-left'
      ? 'float-left mr-3'
      : 'float-right ml-3'
    : ''

  const label = caption ? (
    <figcaption className="text-center text-xs text-muted-foreground">{caption}</figcaption>
  ) : null

  return (
    <NodeViewWrapper
      className={cn(
        'my-1 transition-[width] duration-200',
        floats ? placement : 'block',
        // Written out because both branches above produce a class name Tailwind must see.
        floats && layout === 'float-left' && 'float-left mr-3',
        floats && layout === 'float-right' && 'float-right ml-3',
      )}
      contentEditable={false}
      style={floats ? { width: share } : undefined}
    >
      <figure
        className={cn(
          'm-0 flex flex-col gap-1 transition-[width] duration-200',
          !floats &&
            (layout === 'block-left'
              ? 'mr-auto'
              : layout === 'block-right'
                ? 'ml-auto'
                : 'mx-auto'),
        )}
        style={{ width: floats ? '100%' : share }}
      >
        {captionAbove ? label : null}
        <img
          src={String(node.attrs.src ?? '')}
          alt={String(node.attrs.alt ?? '')}
          title={node.attrs.title ? String(node.attrs.title) : undefined}
          className="h-auto w-full max-w-full cursor-zoom-in rounded-md border border-border"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setExpanded((current) => !current)}
        />
        {captionAbove ? null : label}
      </figure>
    </NodeViewWrapper>
  )
}

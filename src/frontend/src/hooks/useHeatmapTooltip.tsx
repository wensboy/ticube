import { useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { createPortal } from 'react-dom'

type HeatmapTooltip = { text: string; left: number; top: number }
type TooltipPosition = { left: number; top: number }

const viewportEdge = 8
const cellOffset = 6

// clamp keeps a value inside the [min, max] range, collapsing to min when the range is inverted.
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

// useHeatmapTooltip gives one heatmap a single floating bubble for all of its cells.
//
// A tooltip component per cell would mount one instance per day, and a year of days is hundreds of them. The cells
// only report the pointer coming in and going out instead, and this hook keeps the one bubble they share. The bubble
// is portalled to the body: the grids get their own compositing layer once they scroll sideways, and a z-index
// inside the card cannot lift anything past that.
export function useHeatmapTooltip() {
  const [cell, setCell] = useState<HeatmapTooltip | null>(null)
  const [position, setPosition] = useState<TooltipPosition | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)

  // show anchors the bubble on the cell the pointer entered, in viewport coordinates - the space a portalled,
  // fixed bubble is positioned in.
  const show = (event: MouseEvent<Element>, text: string) => {
    const box = event.currentTarget.getBoundingClientRect()
    setPosition(null)
    setCell({ text, left: box.left + box.width / 2, top: box.top })
  }

  const hide = () => {
    setCell(null)
    setPosition(null)
  }

  // Measure the rendered bubble and clamp it inside the viewport so cells near an edge never push it off screen.
  useLayoutEffect(() => {
    if (!cell || !tooltipRef.current) {
      return
    }
    const rect = tooltipRef.current.getBoundingClientRect()
    const left = clamp(cell.left - rect.width / 2, viewportEdge, window.innerWidth - rect.width - viewportEdge)
    const top = clamp(
      cell.top - cellOffset - rect.height,
      viewportEdge,
      window.innerHeight - rect.height - viewportEdge,
    )
    setPosition({ left, top })
  }, [cell])

  const tooltip = cell
    ? createPortal(
        <div
          ref={tooltipRef}
          className="pointer-events-none fixed z-[60] rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background"
          style={{
            left: position?.left ?? 0,
            top: position?.top ?? 0,
            visibility: position ? 'visible' : 'hidden',
          }}
        >
          {cell.text}
        </div>,
        document.body,
      )
    : null

  return { show, hide, tooltip }
}

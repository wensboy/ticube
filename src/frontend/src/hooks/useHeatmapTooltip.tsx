import { useState } from 'react'
import type { MouseEvent } from 'react'
import { createPortal } from 'react-dom'

type HeatmapTooltip = { text: string; left: number; top: number }

// useHeatmapTooltip gives one heatmap a single floating bubble for all of its cells.
//
// A tooltip component per cell would mount one instance per day, and a year of days is hundreds of them. The cells
// only report the pointer coming in and going out instead, and this hook keeps the one bubble they share. The bubble
// is portalled to the body: the grids get their own compositing layer once they scroll sideways, and a z-index
// inside the card cannot lift anything past that.
export function useHeatmapTooltip() {
  const [cell, setCell] = useState<HeatmapTooltip | null>(null)

  // show anchors the bubble on the cell the pointer entered, in viewport coordinates - the space a portalled,
  // fixed bubble is positioned in.
  const show = (event: MouseEvent<Element>, text: string) => {
    const box = event.currentTarget.getBoundingClientRect()
    setCell({ text, left: box.left + box.width / 2, top: box.top })
  }

  const hide = () => setCell(null)

  const tooltip = cell
    ? createPortal(
        <div
          className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-full rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background"
          style={{ left: cell.left, top: cell.top - 6 }}
        >
          {cell.text}
        </div>,
        document.body,
      )
    : null

  return { show, hide, tooltip }
}

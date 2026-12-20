import { useLayoutEffect, useRef, useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

// measureCanvas is shared by every instance: measuring a string needs a 2d context and creating one per render would
// allocate for no reason.
let measureCanvas: HTMLCanvasElement | null = null

function measureContext(): CanvasRenderingContext2D | null {
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas')
  }
  return measureCanvas.getContext('2d')
}

// fitMiddle keeps as much of the head and the tail as fits the width, with an ellipsis between them.
//
// The binary search asks how many characters fit rather than guessing a ratio: a path mixes narrow slashes with wide
// names, so only measuring the candidate tells the truth. Code points are used instead of code units to keep a
// surrogate pair from being cut in half.
function fitMiddle(text: string, width: number, font: string): string {
  const context = measureContext()
  if (!context || width <= 0) {
    return text
  }
  context.font = font
  if (context.measureText(text).width <= width) {
    return text
  }

  const characters = Array.from(text)
  const ellipsis = '...'
  let low = 0
  let high = characters.length
  let fitted = ellipsis
  while (low <= high) {
    const kept = Math.floor((low + high) / 2)
    const head = Math.ceil(kept / 2)
    const tail = kept - head
    const candidate =
      characters.slice(0, head).join('') + ellipsis + characters.slice(characters.length - tail).join('')
    if (context.measureText(candidate).width <= width) {
      fitted = candidate
      low = kept + 1
    } else {
      high = kept - 1
    }
  }
  return fitted
}

// MiddleEllipsis shows one line of text, shortened in the middle when it does not fit. The tooltip always carries the
// full text, because the shortened form is only meant to keep the leading and trailing parts recognisable.
export function MiddleEllipsis({ text, className }: { text: string; className?: string }) {
  const elementRef = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(text)

  useLayoutEffect(() => {
    const element = elementRef.current
    if (!element) {
      return
    }
    let cancelled = false
    const update = () => {
      if (cancelled) {
        return
      }
      const style = window.getComputedStyle(element)
      const font = style.font || `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      setShown(fitMiddle(text, element.clientWidth, font))
    }
    update()

    const observer = new ResizeObserver(update)
    observer.observe(element)
    if (document.fonts) {
      void document.fonts.ready.then(update)
    }
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [text])

  return (
    <Tooltip>
      <TooltipTrigger render={<span className="flex min-w-0 flex-1 overflow-hidden" />}>
        <span
          ref={elementRef}
          className={cn('block w-full min-w-0 overflow-hidden whitespace-nowrap', className)}
        >
          {shown}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-md break-all">{text}</TooltipContent>
    </Tooltip>
  )
}

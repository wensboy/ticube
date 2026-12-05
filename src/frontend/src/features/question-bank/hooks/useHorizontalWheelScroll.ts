import { useEffect, useRef } from 'react'

// useHorizontalWheelScroll turns the vertical wheel into horizontal scrolling for one strip.
//
// The listener is attached natively and non passively: the default action it has to cancel - the list scrolling
// behind the row - cannot be cancelled from a React wheel handler, which is registered as passive. A strip whose
// tags already fit is left alone, so the wheel behaves like it does everywhere else in the list.
export function useHorizontalWheelScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const strip = ref.current
    if (!strip) {
      return
    }

    const onWheel = (event: WheelEvent) => {
      if (strip.scrollWidth <= strip.clientWidth) {
        return
      }
      event.preventDefault()
      strip.scrollLeft += event.deltaY
    }

    strip.addEventListener('wheel', onWheel, { passive: false })
    return () => strip.removeEventListener('wheel', onWheel)
  }, [])

  return ref
}

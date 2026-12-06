import { useEffect } from 'react'

// useViewportScrollPin keeps the document at the top.
//
// The shell is exactly one viewport tall and every page scrolls inside it, so the document itself should never move.
// The engine still scrolls it when a portalled popup or a control near the bottom edge is asked to come into view -
// `overflow: clip`, which would forbid that, is not honoured here - and the whole shell travels with the scroll,
// leaving a strip of unpainted document under the last row. Undoing the scroll as it happens keeps the frame put.
export function useViewportScrollPin() {
  useEffect(() => {
    const root = document.scrollingElement ?? document.documentElement

    const pin = () => {
      if (root.scrollTop !== 0) {
        root.scrollTop = 0
      }
      if (root.scrollLeft !== 0) {
        root.scrollLeft = 0
      }
    }

    pin()
    // scroll fires after the browser already moved the page; focusin fires before a focused control is brought into
    // view, so pinning on both keeps the flash to nothing in practice.
    window.addEventListener('scroll', pin, { passive: true })
    window.addEventListener('focusin', pin)
    return () => {
      window.removeEventListener('scroll', pin)
      window.removeEventListener('focusin', pin)
    }
  }, [])
}

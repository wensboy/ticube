import { useCallback, useEffect, useRef, useState } from 'react'

/** copyFeedbackMs is how long the tick stays on screen: long enough to register, short enough not to become state. */
const copyFeedbackMs = 1500

/**
 * useCopyToClipboard copies a string and reports it for a moment.
 *
 * Every copy control in the interface answers the same way - a tick replaces the icon, then the icon comes back - so
 * the behaviour lives here rather than in each button. The timer is kept in a ref and cleared on unmount, which is what
 * stops a late tick from setting state on a gone component.
 */
export function useCopyToClipboard() {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current)
      }
    }
  }, [])

  const copy = useCallback(async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // A clipboard the platform refuses is not worth an error banner: the icon simply does not confirm.
      return
    }
    setCopied(true)
    if (timer.current) {
      clearTimeout(timer.current)
    }
    timer.current = setTimeout(() => setCopied(false), copyFeedbackMs)
  }, [])

  return { copied, copy }
}

import { useEffect, useState } from 'react'
import type { FieldValues, Path, UseFormWatch } from 'react-hook-form'

// useFieldHints hides the hint of a field the person just emptied.
//
// Validation runs on submit and re-runs on change afterwards, so an emptied field would keep, or regain, its hint:
// the resolver only sees an empty value, not the fact that the box was cleared on purpose. The hook keeps that fact
// instead of fighting the resolver, and a field answers `true` here while its hint should stay off screen.
//
// Clearing a field hides its hint until the next attempt, typing into it asks for the hint again, and submitting asks
// about every field again, which is what makes the hints of a second attempt complete.
export function useFieldHints<T extends FieldValues>(
  watch: UseFormWatch<T>,
  submitCount: number,
): (name: Path<T>) => boolean {
  const [hidden, setHidden] = useState<ReadonlySet<Path<T>>>(() => new Set())

  useEffect(() => {
    const subscription = watch((values, { name }) => {
      if (!name) {
        return
      }
      const empty = !(values as Record<string, unknown>)[name]
      setHidden((current) => {
        if (empty === current.has(name)) {
          return current
        }
        const next = new Set(current)
        if (empty) {
          next.add(name)
        } else {
          next.delete(name)
        }
        return next
      })
    })
    return () => subscription.unsubscribe()
  }, [watch])

  useEffect(() => {
    // Nothing hidden is the common case, so the reset keeps the same set instead of re-rendering for it.
    setHidden((current) => (current.size === 0 ? current : new Set()))
  }, [submitCount])

  return (name) => hidden.has(name)
}

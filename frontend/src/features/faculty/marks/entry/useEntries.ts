import { useCallback, useEffect, useState } from 'react'
import type { Entries } from './scoreEntry.ts'

/**
 * Entries stay in memory only: leaving the page by accident does not lose a list
 * of marks half typed, and nothing about students is stored on the device. A key
 * names the signed-in identity, and entries of any other identity are dropped.
 */
const kept = new Map<string, Entries>()
const keyOf = (scope: string, assessmentId: string) => `${scope}|${assessmentId}`

/** Forget what was typed once it is saved. */
export const dropEntries = (scope: string, assessmentId: string) => void kept.delete(keyOf(scope, assessmentId))

/** What is typed and not saved yet, by student. */
export function useEntries(scope: string, assessmentId: string) {
  const [entries, setEntries] = useState<Entries>(() => kept.get(keyOf(scope, assessmentId)) ?? {})
  const [isRestored, setRestored] = useState(() => Object.keys(entries).length > 0)

  useEffect(() => {
    for (const key of kept.keys()) if (!key.startsWith(`${scope}|`)) kept.delete(key)
    if (Object.keys(entries).length) kept.set(keyOf(scope, assessmentId), entries)
    else dropEntries(scope, assessmentId)
  }, [scope, assessmentId, entries])

  return {
    entries,
    isRestored,
    enter: useCallback((studentId: string, text: string) => {
      setEntries((current) => ({ ...current, [studentId]: text }))
    }, []),
    clear: useCallback(() => {
      setEntries({})
      setRestored(false)
    }, []),
  }
}

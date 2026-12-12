import { useCallback, useEffect, useState } from 'react'
import type { AttendanceMark } from '../../../../types/attendance.ts'

/** The day and the marks entered for a class that is not saved yet. */
interface MarkDraft {
  heldOn: string
  marks: Readonly<Record<string, AttendanceMark>>
}

/**
 * Drafts stay in memory only: leaving the page by accident does not lose a
 * class half marked, and nothing about students is stored on the device. A key
 * names the signed-in identity, and drafts of any other identity are dropped.
 */
const drafts = new Map<string, MarkDraft>()
const keyOf = (scope: string, offeringId: string) => `${scope}|${offeringId}`

/** Forget a class's draft once it is saved. */
export const dropDraft = (scope: string, offeringId: string) => void drafts.delete(keyOf(scope, offeringId))

/** A new class on the last day that can be marked, or the draft left behind earlier. */
export function useMarkDraft(scope: string, offeringId: string, from: string, until: string) {
  const [draft, setDraft] = useState<MarkDraft>(() => {
    const kept = drafts.get(keyOf(scope, offeringId))
    return kept && kept.heldOn >= from && kept.heldOn <= until ? kept : { heldOn: until, marks: {} }
  })
  const [isRestored, setRestored] = useState(() => Object.keys(draft.marks).length > 0)

  useEffect(() => {
    for (const key of drafts.keys()) if (!key.startsWith(`${scope}|`)) drafts.delete(key)
    if (Object.keys(draft.marks).length) drafts.set(keyOf(scope, offeringId), draft)
    else dropDraft(scope, offeringId)
  }, [scope, offeringId, draft])

  return {
    ...draft,
    isRestored,
    setDay: (heldOn: string) => setDraft((current) => ({ ...current, heldOn })),
    /** Null takes the mark away. */
    setMark: useCallback((studentId: string, mark: AttendanceMark | null) => {
      setDraft((current) => {
        const { [studentId]: _previous, ...others } = current.marks
        return { ...current, marks: mark ? { ...others, [studentId]: mark } : others }
      })
    }, []),
    /** Present for each of these students who has no mark yet. */
    markPresent: (studentIds: readonly string[]) =>
      setDraft((current) => ({
        ...current,
        marks: { ...Object.fromEntries(studentIds.map((id) => [id, 'present' as const])), ...current.marks },
      })),
    startAgain: () => {
      setDraft({ heldOn: until, marks: {} })
      setRestored(false)
    },
  }
}

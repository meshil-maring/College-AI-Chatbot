import { useEffect, useState } from 'react'

interface Edit<Value> {
  /** The version it was made on. The server refuses to save it over a later one. */
  base: number
  value: Value
}

/**
 * Edits stay in memory only: leaving the page by accident does not lose a week half
 * made. A key names the signed-in identity, and edits of any other are dropped.
 */
const kept = new Map<string, Edit<unknown>>()

/** What is changed here and not saved yet, on top of what the server has. */
export function useVersionedEdit<Value>({
  scope,
  id,
  saved,
  version,
  isSame,
}: {
  scope: string
  /** What is edited, such as one section's timetable. */
  id: string
  /** What the server has, or null while it has nothing. */
  saved: Value | null
  version: number
  isSame: (one: Value, other: Value) => boolean
}) {
  const key = `${scope}|${id}`
  const [edit, setEdit] = useState(() => (kept.get(key) as Edit<Value> | undefined) ?? null)
  const [isRestored, setRestored] = useState(edit !== null)
  const isDirty = edit !== null && !(saved !== null && isSame(edit.value, saved))

  useEffect(() => {
    for (const other of kept.keys()) if (!other.startsWith(`${scope}|`)) kept.delete(other)
    if (isDirty) kept.set(key, edit)
    else kept.delete(key)
  }, [scope, key, edit, isDirty])

  return {
    value: isDirty ? edit.value : saved,
    isDirty,
    /** Kept from an earlier visit to this page. */
    isRestored: isRestored && isDirty,
    /** Someone else changed it after this edit was begun. */
    isBehind: isDirty && version > edit.base,
    /** The version to send with it. */
    base: isDirty ? edit.base : version,
    change: (value: Value) => setEdit({ base: isDirty ? edit.base : version, value }),
    /** Keep the edit, now on top of this version. */
    rebase: (next: number) => setEdit((current) => current && { ...current, base: next }),
    clear: () => {
      setEdit(null)
      setRestored(false)
    },
    /** Once it is saved, also when the page was left meanwhile. */
    forget: () => void kept.delete(key),
  }
}

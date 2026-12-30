import { useClassChange, type ClassChange } from '../faculty/shared/useClassChange.ts'
import { timetablesKey } from './timetableQueries.ts'

type TimetableChange<Values, Saved> = Omit<ClassChange<Values, Saved>, 'queryKey' | 'unconfirmed' | 'staysOpen'>

/** Sends one change to the college day or a timetable at a time, then reads all of them again. */
export function useTimetableChange<Values, Saved extends { institution_id: string }>(
  change: TimetableChange<Values, Saved>,
) {
  return useClassChange({
    ...change,
    staysOpen: true,
    queryKey: timetablesKey(change.source),
    unconfirmed: 'The change could not be confirmed.',
  })
}

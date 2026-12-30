import type { MarksSaved } from '../../../types/faculty/classMarks.ts'
import { useClassChange, type ClassChange } from '../shared/useClassChange.ts'
import { marksKey } from './marksQueries.ts'

type MarksChange<Values> = Omit<ClassChange<Values, MarksSaved>, 'queryKey' | 'unconfirmed'> & { offeringId: string }

/** Sends one change to a class's marks at a time, then reads those marks again. */
export function useMarksChange<Values>({ offeringId, ...change }: MarksChange<Values>) {
  return useClassChange({
    ...change,
    queryKey: marksKey(change.source, offeringId),
    unconfirmed: 'The saved marks could not be confirmed.',
  })
}

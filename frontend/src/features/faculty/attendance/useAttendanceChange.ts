import type { AttendanceSaved } from '../../../types/attendance.ts'
import { useClassChange, type ClassChange } from '../shared/useClassChange.ts'
import { attendanceKey } from './attendanceQueries.ts'

type AttendanceChange<Values> = Omit<ClassChange<Values, AttendanceSaved>, 'queryKey' | 'unconfirmed'> & {
  offeringId: string
}

/** Sends one change to a class's attendance at a time, then reads that attendance again. */
export function useAttendanceChange<Values>({ offeringId, ...change }: AttendanceChange<Values>) {
  return useClassChange({
    ...change,
    queryKey: attendanceKey(change.source, offeringId),
    unconfirmed: 'The saved attendance could not be confirmed.',
  })
}

import type { SectionTimetable, Timetable, TimetableWeek } from '../../../types/timetable/classTimetables.ts'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import { useVersionedEdit } from '../useVersionedEdit.ts'
import { isSameWeek } from './weekModel.ts'

/** The week as it is changed on the page, on top of the saved draft if there is one. */
export function useWeekEdit(source: FacultySource, data: SectionTimetable, draft: Timetable | null) {
  return useVersionedEdit<TimetableWeek>({
    scope: source.scope,
    id: `timetable:${data.academic_section_id}`,
    saved: draft && { starts_on: draft.starts_on, entries: draft.entries },
    version: data.version,
    isSame: isSameWeek,
  })
}

export type WeekEdit = ReturnType<typeof useWeekEdit>

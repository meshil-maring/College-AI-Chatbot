import { publishTimetable, removeTimetable, saveDraft } from '../../../../services/academics/classTimetablesApi.ts'
import type { SectionTimetable, Timetable, TimetableWeek } from '../../../../types/timetable/classTimetables.ts'
import type { FacultySource } from '../../../faculty/shared/facultySource.ts'
import { useTimetableChange } from '../../useTimetableChange.ts'
import type { WeekEdit } from '../useWeekEdit.ts'

/**
 * Saves, publishes or discards the draft. Publishing saves what has changed first, so
 * nobody publishes less than they see; if only the publishing fails, the saved draft
 * stays and it can be tried again.
 */
export function useDraftChanges(source: FacultySource, data: SectionTimetable, edit: WeekEdit) {
  const { token } = source
  const sectionId = data.academic_section_id

  async function save(week: TimetableWeek) {
    const saved = await saveDraft(token, sectionId, { version: edit.base, ...week })
    edit.forget()
    return saved
  }
  const saving = useTimetableChange({
    source,
    send: save,
    saved: 'Draft saved',
    failed: 'The draft was not saved',
  })
  const publishing = useTimetableChange({
    source,
    send: async (week: TimetableWeek) => {
      let version = edit.base
      if (edit.isDirty) {
        version = (await save(week)).version
        edit.rebase(version)
      }
      return publishTimetable(token, sectionId, version)
    },
    saved: 'Timetable published',
    failed: 'The timetable was not published',
  })
  const discarding = useTimetableChange({
    source,
    send: async (draft: Timetable) => {
      const removed = await removeTimetable(token, sectionId, draft.timetable_id, data.version)
      edit.forget()
      return removed
    },
    saved: 'Draft discarded',
    failed: 'The draft was not discarded',
  })
  return {
    saving,
    publishing,
    discarding,
    isSending: saving.isSending || publishing.isSending || discarding.isSending,
    clearErrors() {
      saving.clearError()
      publishing.clearError()
      discarding.clearError()
    },
  }
}

export type DraftChanges = ReturnType<typeof useDraftChanges>

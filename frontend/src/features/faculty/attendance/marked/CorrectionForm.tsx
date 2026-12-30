import { useCallback, useState } from 'react'
import { navigateTo } from '../../../../lib/navigation.ts'
import { correctClass, removeClass } from '../../../../services/academics/classAttendanceApi.ts'
import type { AttendanceMark, ClassMarkCorrections, MarkedClassDetails } from '../../../../types/attendance.ts'
import { heldLabel, MARK_LABEL } from '../../../attendance/attendanceLabels.ts'
import { DANGER_BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { SectionCard } from '../../../student/shared/SectionState.tsx'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import { classAttendancePath } from '../../classes/classRoutes.ts'
import type { FacultySource } from '../../shared/facultySource.ts'
import type { SheetStudent } from '../sheet/MarkRow.tsx'
import MarkSheet from '../sheet/MarkSheet.tsx'
import ConfirmDialog from '../../shared/ConfirmDialog.tsx'
import SaveBar from '../../shared/SaveBar.tsx'
import { useUnsavedWarning } from '../../shared/useUnsavedWarning.ts'
import { useAttendanceChange } from '../useAttendanceChange.ts'

type Marks = Readonly<Record<string, AttendanceMark | null>>

/**
 * Corrects single marks of a class already saved, or removes the class. Only the
 * marks that differ are sent, with the version they were made on.
 */
export default function CorrectionForm({ source, data }: { source: FacultySource; data: MarkedClassDetails }) {
  const offeringId = data.academic_offering_id
  const [entered, setEntered] = useState<Marks>({})
  const [search, setSearch] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [isRemoving, setRemoving] = useState(false)
  const shared = { source, offeringId }
  const correction = useAttendanceChange({
    ...shared,
    send: (values: ClassMarkCorrections) => correctClass(source.token, offeringId, data.session_id, values),
    saved: 'Attendance corrected',
    failed: 'The correction was not saved',
    staysOpen: true,
  })
  const removal = useAttendanceChange({
    ...shared,
    send: (version: number) => removeClass(source.token, offeringId, data.session_id, version),
    saved: 'Class removed',
    failed: 'The class was not removed',
  })
  const isSending = correction.isSending || removal.isSending

  const changes = data.students.filter(
    (student) => entered[student.student_id] !== undefined && entered[student.student_id] !== student.mark,
  )
  const changed = new Set(changes.map((student) => student.student_id))
  const students: SheetStudent[] = data.students.map((student) => {
    const joinedLater = Boolean(student.joined_on && student.joined_on > data.held_on)
    const canBeEmpty = !student.mark || joinedLater
    const about = student.in_class ? joinedLater && `Joined ${formatDay(student.joined_on)}` : 'No longer in this class'
    const before =
      changed.has(student.student_id) && `Was ${student.mark ? MARK_LABEL[student.mark] : 'without a mark'}`
    return {
      ...student,
      mark: changed.has(student.student_id) ? entered[student.student_id] : student.mark,
      required: !canBeEmpty,
      canBeEmpty,
      note: [about, before].filter(Boolean).join(' · ') || undefined,
    }
  })
  useUnsavedWarning(changes.length > 0)

  const mark = useCallback((studentId: string, value: AttendanceMark | null) => {
    setProblem(null)
    setEntered((current) => ({ ...current, [studentId]: value }))
  }, [])

  function save() {
    if (!changes.length) return setProblem('Change a mark first.')
    setProblem(null)
    correction.send(
      {
        version: data.version,
        marks: Object.fromEntries(changes.map((student) => [student.student_id, entered[student.student_id]])),
      },
      () => setEntered({}),
    )
  }

  return (
    <>
      <SectionCard title="Students" headingId="correct-students">
        <MarkSheet
          label="Correct a mark"
          students={students}
          search={search}
          onSearch={setSearch}
          onMark={mark}
          disabled={isSending}
        />
      </SectionCard>
      <SaveBar
        summary={
          changes.length ? `${changes.length} ${changes.length === 1 ? 'change' : 'changes'} to save` : 'No changes yet'
        }
        problem={problem ?? correction.error?.message ?? null}
        label="Save corrections"
        isSending={correction.isSending}
        onSave={save}
      />
      <SectionCard title="Marked by mistake?" headingId="remove-class">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose text-sm text-muted">
            Remove the class if it was not held, or was marked for the wrong day or subject.
          </p>
          <button type="button" onClick={() => setRemoving(true)} disabled={isSending} className={DANGER_BUTTON_CLASS}>
            Remove this class
          </button>
        </div>
      </SectionCard>
      {isRemoving ? (
        <ConfirmDialog
          title="Remove this class?"
          confirm="Remove class"
          sending="Removing…"
          cancel="Keep it"
          isDanger
          isSending={removal.isSending}
          error={removal.error?.message ?? null}
          onConfirm={() =>
            removal.send(data.version, () => navigateTo(classAttendancePath(offeringId), { replace: true }))
          }
          onClose={() => {
            removal.clearError()
            setRemoving(false)
          }}
        >
          The class of {heldLabel(data)} stops counting for every student in it. Use this when the class was not held,
          or was marked for the wrong day or subject. Its record is kept, but it cannot be brought back here.
        </ConfirmDialog>
      ) : null}
    </>
  )
}

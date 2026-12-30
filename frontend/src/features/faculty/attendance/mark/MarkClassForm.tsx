import { useCallback, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { navigateTo } from '../../../../lib/navigation.ts'
import { markClass } from '../../../../services/academics/classAttendanceApi.ts'
import type { AttendanceMark, ClassMarks, ClassRegister } from '../../../../types/attendance.ts'
import { countMarks, markCounts } from '../../../attendance/attendanceLabels.ts'
import { SectionCard } from '../../../student/shared/SectionState.tsx'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import { classAttendancePath } from '../../classes/classRoutes.ts'
import type { FacultySource } from '../../shared/facultySource.ts'
import SaveBar from '../../shared/SaveBar.tsx'
import { missingMarks } from '../../shared/studentNames.ts'
import { useUnsavedWarning } from '../../shared/useUnsavedWarning.ts'
import { notListed } from '../attendanceText.ts'
import type { SheetStudent } from '../sheet/MarkRow.tsx'
import MarkSheet from '../sheet/MarkSheet.tsx'
import { useAttendanceChange } from '../useAttendanceChange.ts'
import ClassDayFields from './ClassDayFields.tsx'
import { dropDraft, useMarkDraft } from './useMarkDraft.ts'

/** Everyone who takes the class now, with the mark entered so far. A later joiner may have none. */
function sheetStudents(
  register: ClassRegister,
  day: string,
  marks: Readonly<Record<string, AttendanceMark>>,
): SheetStudent[] {
  return register.students.flatMap((student) => {
    if (!student.joined_on) return []
    const joinedLater = student.joined_on > day
    return {
      ...student,
      mark: marks[student.student_id] ?? null,
      required: !joinedLater,
      canBeEmpty: joinedLater,
      note: joinedLater ? `Joined ${formatDay(student.joined_on)}` : undefined,
    }
  })
}

/** The day, a mark for every student and one save. Marks are kept when the page is left or a save fails. */
export default function MarkClassForm({
  source,
  register,
  from,
  until,
}: {
  source: FacultySource
  register: ClassRegister
  from: string
  until: string
}) {
  const offeringId = register.academic_offering_id
  const draft = useMarkDraft(source.scope, offeringId, from, until)
  const { heldOn, setMark } = draft
  const [search, setSearch] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [showMissing, setShowMissing] = useState(false)
  // Names the day and how many classes it has, so the answer ends when either changes.
  const [anotherFor, setAnotherFor] = useState<string | null>(null)
  const form = useRef<HTMLDivElement>(null)
  const change = useAttendanceChange({
    source,
    offeringId,
    send: (values: ClassMarks) => markClass(source.token, offeringId, values),
    saved: 'Attendance saved',
    failed: 'Attendance was not saved',
    onSaved: () => dropDraft(source.scope, offeringId),
  })

  const sameDay = register.sessions.filter((session) => session.held_on === heldOn)
  const dayKey = `${heldOn}:${sameDay.length}`
  const students = sheetStudents(register, heldOn || until, draft.marks)
  const marked = students.filter((student) => student.mark)
  useUnsavedWarning(marked.length > 0)

  /** A new mark ends what the last try complained about; rows still without one stay pointed out. */
  const mark = useCallback(
    (studentId: string, value: AttendanceMark | null) => {
      setProblem(null)
      setMark(studentId, value)
    },
    [setMark],
  )

  /** Says what is missing and moves to it. */
  function refuse(message: string, target: string) {
    flushSync(() => {
      setProblem(message)
      setSearch('')
      setShowMissing(true)
    })
    form.current?.querySelector<HTMLElement>(target)?.focus()
  }

  function save() {
    if (!(heldOn >= from && heldOn <= until))
      return refuse(`Choose a day from ${formatDay(from)} to ${formatDay(until)}.`, '#class-day')
    if (sameDay.length && anotherFor !== dayKey)
      return refuse('This day already has a class. Tick the box if another one was held.', '#another-class')
    const missing = students.filter((student) => student.required && !student.mark)
    if (missing.length) return refuse(missingMarks(missing), `[data-student="${missing[0].student_id}"] input`)
    if (!marked.length) return refuse('Mark at least one student.', '[data-student] input')
    setProblem(null)
    change.send(
      {
        held_on: heldOn,
        class_number: sameDay.length + 1,
        marks: Object.fromEntries(marked.map((student) => [student.student_id, student.mark as AttendanceMark])),
      },
      () => navigateTo(classAttendancePath(offeringId), { replace: true }),
    )
  }

  const waiting = register.students.filter((student) => !student.is_registered)
  const counts = marked.length ? ` · ${markCounts(countMarks(marked.map((student) => student.mark)))}` : ''
  return (
    <div ref={form} className="space-y-6">
      <ClassDayFields
        heldOn={heldOn}
        from={from}
        until={until}
        sameDay={sameDay}
        offeringId={offeringId}
        isAnother={anotherFor === dayKey}
        disabled={change.isSending}
        onDay={(day) => {
          setProblem(null)
          change.clearError()
          draft.setDay(day)
        }}
        onAnother={(another) => {
          setProblem(null)
          setAnotherFor(another ? dayKey : null)
        }}
      />
      <SectionCard title="Students" headingId="mark-students">
        {draft.isRestored ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-lg border border-info bg-info-bg px-3 py-1 text-sm text-info">
            <p>Your unsaved marks were kept.</p>
            <button
              type="button"
              onClick={() => {
                draft.startAgain()
                setShowMissing(false)
                setProblem(null)
              }}
              className="underline underline-offset-4"
            >
              Start again
            </button>
          </div>
        ) : null}
        <MarkSheet
          label="Mark each student"
          students={students}
          search={search}
          onSearch={setSearch}
          onMark={mark}
          onMarkRest={() => {
            setProblem(null)
            draft.markPresent(students.filter((student) => student.required).map((student) => student.student_id))
          }}
          showMissing={showMissing}
          disabled={change.isSending}
        />
        {waiting.length ? <p className="mt-3 text-xs text-muted">{notListed(waiting)}</p> : null}
      </SectionCard>
      <SaveBar
        summary={`${marked.length} of ${students.length} marked${counts}`}
        problem={problem ?? change.error?.message ?? null}
        label="Save attendance"
        isSending={change.isSending}
        onSave={save}
      />
    </div>
  )
}

import { useCallback, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { publishAssessment, saveMarks } from '../../../../services/academics/classMarksApi.ts'
import type { AssessmentRecord, Mark } from '../../../../types/faculty/classMarks.ts'
import { BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { EmptyBlock, SectionCard } from '../../../student/shared/SectionState.tsx'
import ConfirmDialog from '../../shared/ConfirmDialog.tsx'
import type { FacultySource } from '../../shared/facultySource.ts'
import SaveBar from '../../shared/SaveBar.tsx'
import { missingMarks } from '../../shared/studentNames.ts'
import { useUnsavedWarning } from '../../shared/useUnsavedWarning.ts'
import { useMarksChange } from '../useMarksChange.ts'
import { ABSENT, marksToSend, scoreRows } from './scoreEntry.ts'
import ScoreSheet from './ScoreSheet.tsx'
import { dropEntries, useEntries } from './useEntries.ts'

/**
 * Enters the marks of a draft and publishes them, or corrects published ones. Only
 * the marks that differ are sent, with the version they were made on. Publishing
 * saves what is typed first, so nobody publishes less than they see.
 */
export default function ScoreForm({ source, data }: { source: FacultySource; data: AssessmentRecord }) {
  const { academic_offering_id: offeringId, assessment_id: assessmentId } = data
  const isDraft = !data.published_at
  const { entries, isRestored, enter, clear } = useEntries(source.scope, assessmentId)
  const [search, setSearch] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [showMissing, setShowMissing] = useState(false)
  const [isAsking, setAsking] = useState(false)
  const form = useRef<HTMLDivElement>(null)
  // Marks saved just before a publish that failed raise the version the page has read.
  const reached = useRef(0)

  async function save(marks: Record<string, Mark>) {
    const version = Math.max(data.version, reached.current)
    const saved = await saveMarks(source.token, offeringId, assessmentId, { version, marks })
    reached.current = saved.version
    return saved
  }
  const shared = {
    source,
    offeringId,
    staysOpen: true,
    onSaved: () => dropEntries(source.scope, assessmentId),
  }
  const saving = useMarksChange({
    ...shared,
    send: save,
    saved: isDraft ? 'Draft saved' : 'Marks corrected',
    failed: isDraft ? 'The draft was not saved' : 'The correction was not saved',
  })
  const publishing = useMarksChange({
    ...shared,
    send: async (marks: Record<string, Mark>) => {
      if (Object.keys(marks).length) await save(marks)
      const version = Math.max(data.version, reached.current)
      return publishAssessment(source.token, offeringId, assessmentId, version)
    },
    saved: 'Marks published',
    failed: 'The marks were not published',
  })
  // Someone else may publish it meanwhile; then there is nothing left to ask.
  const isPublishing = isAsking && isDraft
  const isSending = saving.isSending || publishing.isSending

  const rows = scoreRows(data, entries)
  const changes = rows.filter((row) => row.isChanged).length
  const withMark = rows.filter((row) => row.entered !== null && row.entered !== undefined)
  const absent = withMark.filter((row) => row.entered === ABSENT).length
  useUnsavedWarning(changes > 0)

  const onEnter = useCallback(
    (studentId: string, text: string) => {
      setProblem(null)
      enter(studentId, text)
    },
    [enter],
  )

  /** Says what is wrong and moves to it. */
  function refuse(message: string, studentId?: string) {
    flushSync(() => {
      setProblem(message)
      setSearch('')
    })
    const row = studentId ? `[data-student="${studentId}"] ` : ''
    form.current?.querySelector<HTMLElement>(`${row}[data-score]`)?.focus()
    return false
  }

  /** Whether everything typed is a mark, and nobody who needs one is without it. */
  function isReady(needsAll: boolean) {
    const wrong = rows.find((row) => row.entered === undefined)
    if (wrong) return refuse(`${wrong.name} needs a mark from 0 to ${data.maximum}.`, wrong.student_id)
    const missing = needsAll ? rows.filter((row) => row.required && row.entered === null) : []
    if (missing.length) {
      setShowMissing(true)
      return refuse(missingMarks(missing), missing[0].student_id)
    }
    setProblem(null)
    return true
  }
  function onSave() {
    if (!changes) return refuse(isDraft ? 'Enter a mark first.' : 'Change a mark first.')
    if (!isReady(!isDraft)) return
    publishing.clearError()
    saving.send(marksToSend(rows), clear)
  }
  function askToPublish() {
    if (!isReady(true)) return
    if (!withMark.length) return refuse('Enter a mark first.')
    saving.clearError()
    setAsking(true)
  }

  if (!rows.length)
    return (
      <SectionCard title="Students" headingId="score-students">
        <EmptyBlock message="Nobody has registered for this subject yet. Students appear here when they finish Semester Registration." />
      </SectionCard>
    )
  return (
    <div ref={form} className="space-y-6">
      <SectionCard title="Students" headingId="score-students">
        {isRestored && changes ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-lg border border-info bg-info-bg px-3 py-1 text-sm text-info">
            <p>Your unsaved marks were kept.</p>
            <button type="button" onClick={clear} className="underline underline-offset-4">
              Discard them
            </button>
          </div>
        ) : null}
        <ScoreSheet
          label={isDraft ? 'Enter each mark' : 'Correct a mark'}
          rows={rows}
          maximum={data.maximum}
          passMark={data.pass_mark}
          search={search}
          onSearch={setSearch}
          onEnter={onEnter}
          showMissing={showMissing}
          disabled={isSending}
        />
      </SectionCard>
      <SaveBar
        summary={`${withMark.length} of ${rows.length} with a mark · ${
          changes ? `${changes} ${changes === 1 ? 'change' : 'changes'} to save` : 'No changes to save'
        }`}
        problem={problem ?? (isPublishing ? null : (saving.error ?? publishing.error)?.message) ?? null}
        label={isDraft ? 'Save draft' : 'Save corrections'}
        isSending={saving.isSending}
        onSave={onSave}
        secondary={
          isDraft ? (
            <button
              type="button"
              onClick={askToPublish}
              disabled={isSending}
              className={`${BUTTON_CLASS} flex-1 sm:flex-none`}
            >
              Publish marks
            </button>
          ) : null
        }
      />
      {isPublishing ? (
        <ConfirmDialog
          title="Publish these marks?"
          confirm="Publish"
          sending="Publishing…"
          cancel="Not yet"
          isSending={publishing.isSending}
          error={publishing.error?.message ?? null}
          onConfirm={() => publishing.send(marksToSend(rows), () => (setAsking(false), clear()))}
          onClose={() => {
            publishing.clearError()
            setAsking(false)
          }}
        >
          {withMark.length} {withMark.length === 1 ? 'student sees' : 'students see'} their mark in {data.name} at once
          {absent ? `, ${absent} of them as absent` : ''}. It cannot become a draft again, but you can{' '}
          {data.is_head ? 'still correct marks' : `correct marks for ${data.teacher_days} days`}.
        </ConfirmDialog>
      ) : null}
    </div>
  )
}

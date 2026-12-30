import { useState } from 'react'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { SectionTimetable, Timetable, TimetableWeek } from '../../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import ConfirmDialog from '../../../faculty/shared/ConfirmDialog.tsx'
import SaveBar from '../../../faculty/shared/SaveBar.tsx'
import { useUnsavedWarning } from '../../../faculty/shared/useUnsavedWarning.ts'
import { SectionCard } from '../../../student/shared/SectionState.tsx'
import EditNotices from '../../EditNotices.tsx'
import { classCount } from '../../timetableText.ts'
import CellDialog from '../cell/CellDialog.tsx'
import ClashList, { FIRST_CLASH } from '../ClashList.tsx'
import { clashCount, openClashes } from '../clashText.ts'
import WeekTable from '../grid/WeekTable.tsx'
import SubjectLoad from '../SubjectLoad.tsx'
import type { WeekEdit } from '../useWeekEdit.ts'
import { setCells, suggestedStart, type PeriodPlace } from '../weekModel.ts'
import { publishText, START_FIELD, weekProblem } from './draftText.ts'
import StartDayField from './StartDayField.tsx'
import type { DraftChanges } from './useDraftChanges.ts'

/** Makes the next timetable of a section: fill the week, save it as a draft, fix its clashes and publish it. */
export default function DraftEditor({
  data,
  draft,
  edit,
  changes,
  onPublished,
}: {
  data: SectionTimetable
  /** The draft as it was last saved. */
  draft: Timetable | null
  edit: WeekEdit
  changes: DraftChanges
  onPublished: (timetableId: string) => void
}) {
  const week = edit.value ?? { starts_on: suggestedStart(data), entries: [] }
  const [opened, setOpened] = useState<PeriodPlace | null>(null)
  const [asked, setAsked] = useState<'publish' | 'discard' | null>(null)
  const [problem, setProblem] = useState<{ problem: string; field?: string } | null>(null)
  const { saving, publishing, discarding, isSending, clearErrors } = changes
  useUnsavedWarning(edit.isDirty)

  // A refusal is about the week, so it is shown beside it and not in the question.
  const isRefused = publishing.error instanceof AdminApiError && publishing.error.status === 409
  if (asked === 'publish' && isRefused) setAsked(null)

  const clashes = openClashes(draft, week.entries)
  const toFix = clashes.filter((clash) => clash.blocks).length
  function change(next: Partial<TimetableWeek>) {
    setProblem(null)
    clearErrors()
    edit.change({ ...week, ...next })
  }
  /** Says what is wrong first, and moves to it. */
  function refuse(wrong: { problem: string; field?: string }) {
    setProblem(wrong)
    if (wrong.field) document.getElementById(wrong.field)?.focus()
  }
  function isReady() {
    clearErrors()
    const wrong = edit.isBehind ? { problem: 'Choose which version to keep first.' } : weekProblem(data, week)
    if (wrong) refuse(wrong)
    else setProblem(null)
    return !wrong
  }
  function onSave() {
    if (!edit.isDirty)
      return refuse({ problem: draft ? 'Nothing has changed since the last save.' : 'Add a class first.' })
    if (isReady()) saving.send(week, edit.clear)
  }
  function askToPublish() {
    if (!week.entries.length) return refuse({ problem: 'Add at least one class first.' })
    if (!isReady()) return
    if (toFix) return refuse({ problem: `Fix the ${clashCount(toFix)} that must be fixed first.`, field: FIRST_CLASH })
    setAsked('publish')
  }
  function askToDiscard() {
    clearErrors()
    setAsked('discard')
  }

  const standing = edit.isDirty ? 'Not saved yet' : draft ? 'Saved as a draft' : 'Nothing to save yet'
  const failure = (saving.error ?? (asked ? null : (publishing.error ?? discarding.error)))?.message
  return (
    <div className="space-y-6">
      <EditNotices edit={edit} version={data.version} />
      <p role="status" className="sr-only">
        {toFix ? `${clashCount(toFix)} to fix before publishing` : ''}
      </p>
      {clashes.length ? (
        <SectionCard title={toFix ? `${clashCount(toFix)} to fix` : 'Please check'} headingId="timetable-clashes">
          <ClashList data={data} clashes={clashes} onOpen={isSending ? undefined : setOpened} />
        </SectionCard>
      ) : null}
      <SectionCard title="Week" headingId="timetable-week">
        <div className="space-y-6">
          <StartDayField
            data={data}
            value={week.starts_on}
            isWrong={problem?.field === START_FIELD}
            disabled={isSending}
            onChange={(starts_on) => change({ starts_on })}
          />
          <WeekTable
            label="Week to fill"
            data={data}
            entries={week.entries}
            clashes={clashes}
            disabled={isSending}
            onOpen={setOpened}
          />
        </div>
      </SectionCard>
      <SectionCard title="Subjects" headingId="timetable-subjects">
        <SubjectLoad data={data} entries={week.entries} />
      </SectionCard>
      <SaveBar
        summary={`${classCount(week.entries.length)} · ${standing}${toFix ? ` · ${clashCount(toFix)} to fix` : ''}`}
        problem={problem?.problem ?? failure ?? null}
        label="Save draft"
        isSending={saving.isSending}
        onSave={onSave}
        secondary={
          <>
            {draft || edit.isDirty ? (
              <button
                type="button"
                onClick={askToDiscard}
                disabled={isSending}
                className={`${BUTTON_CLASS} flex-1 sm:flex-none`}
              >
                Discard
              </button>
            ) : null}
            <button
              type="button"
              onClick={askToPublish}
              disabled={isSending}
              className={`${BUTTON_CLASS} flex-1 sm:flex-none`}
            >
              Publish
            </button>
          </>
        }
      />
      {opened ? (
        <CellDialog
          key={`${opened.weekday}:${opened.period_id}`}
          data={data}
          entries={week.entries}
          place={opened}
          onApply={(periodIds, classes) => {
            change({ entries: setCells(week.entries, opened.weekday, periodIds, classes) })
            setOpened(null)
          }}
          onClose={() => setOpened(null)}
        />
      ) : null}
      {asked === 'publish' ? (
        <ConfirmDialog
          title="Publish this timetable?"
          confirm="Publish"
          sending="Publishing…"
          cancel="Not yet"
          isSending={publishing.isSending}
          error={publishing.error?.message ?? null}
          onConfirm={() =>
            publishing.send(week, (saved) => {
              setAsked(null)
              edit.clear()
              onPublished(saved.timetable_id)
            })
          }
          onClose={() => setAsked(null)}
        >
          {publishText(data, week, clashes.length - toFix)}
        </ConfirmDialog>
      ) : null}
      {asked === 'discard' ? (
        <ConfirmDialog
          title="Discard this draft?"
          confirm="Discard draft"
          sending="Discarding…"
          cancel="Keep it"
          isDanger
          isSending={discarding.isSending}
          error={discarding.error?.message ?? null}
          onConfirm={() => {
            const done = () => {
              setAsked(null)
              edit.clear()
            }
            if (draft) discarding.send(draft, done)
            else done()
          }}
          onClose={() => setAsked(null)}
        >
          Its {week.entries.length === 1 ? 'one class is' : `${week.entries.length} classes are`} lost. A published
          timetable is not affected.
        </ConfirmDialog>
      ) : null}
    </div>
  )
}

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import type { SectionTimetable } from '../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import ClassPageHeader from '../../faculty/classes/ClassPageHeader.tsx'
import ClassReadState from '../../faculty/classes/ClassReadState.tsx'
import { sectionTitle, termTitle } from '../../faculty/classes/classLabels.ts'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import { EmptyBlock, SectionCard } from '../../student/shared/SectionState.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'
import NoPeriodTimes from '../sections/NoPeriodTimes.tsx'
import type { TimetablePlace } from '../timetablePlace.ts'
import { sectionTimetableOptions } from '../timetableQueries.ts'
import DraftEditor from './draft/DraftEditor.tsx'
import { useDraftChanges } from './draft/useDraftChanges.ts'
import PublishedTimetable, { timetableTitle } from './PublishedTimetable.tsx'
import { useWeekEdit } from './useWeekEdit.ts'
import { suggestedStart } from './weekModel.ts'

/**
 * One section's weekly timetable: the one in use, a later one, and the draft of the next.
 * Its Class In-Charge reads the published ones here.
 */
export default function SectionTimetablePage({
  source,
  place,
  sectionId,
  back = { href: place.sections, label: 'Timetables' },
}: {
  source: FacultySource
  place: TimetablePlace
  sectionId: string
  /** The page it was opened from, when that is not the list of timetables. */
  back?: { href: string; label: string }
}) {
  const query = useQuery(sectionTimetableOptions(source, sectionId), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        eyebrow={place.eyebrow}
        title={data ? `Timetable of ${sectionTitle(data)}` : 'Timetable'}
        description={
          data &&
          `${data.program_name} · ${data.semester_name} · ${termTitle(data)}, ${formatDay(data.term_starts_on)} to ${formatDay(data.term_ends_on)}`
        }
        back={back}
      />
      {data ? (
        <Timetables source={source} place={place} data={data} />
      ) : (
        <ClassReadState query={query} loading="Loading the timetable…" />
      )}
    </>
  )
}

const DRAFT = 'draft'

function Timetables({ source, place, data }: { source: FacultySource; place: TimetablePlace; data: SectionTimetable }) {
  const draft = data.timetables.find((timetable) => timetable.status === 'draft') ?? null
  const published = data.timetables.filter((timetable) => timetable.status !== 'draft')
  const edit = useWeekEdit(source, data, draft)
  // Kept here, so publishing finishes also when the draft it published is no longer shown.
  const changes = useDraftChanges(source, data, edit)
  const [asked, setAsked] = useState<string | null>(null)

  if (data.can_change && data.schedule_version === 0) return <NoPeriodTimes place={place} />
  const isMaking = data.can_change && (edit.value !== null || !published.length)
  const views = [
    ...published.map((timetable) => ({ key: timetable.timetable_id, label: timetableTitle(timetable) })),
    ...(isMaking ? [{ key: DRAFT, label: 'Draft' }] : []),
  ]
  const shown = views.find((view) => view.key === asked)?.key ?? (isMaking ? DRAFT : views[0]?.key)
  const open = published.find((timetable) => timetable.timetable_id === shown)
  const hasSubjects = data.subjects.some((subject) => subject.is_active)

  return (
    <div className="space-y-6">
      {views.length > 1 ? (
        <div role="group" aria-label="Timetables of this section" className="flex flex-wrap gap-2">
          {views.map((view) => (
            <button
              key={view.key}
              type="button"
              aria-pressed={view.key === shown}
              onClick={() => setAsked(view.key)}
              className={`${BUTTON_CLASS} aria-pressed:border-accent aria-pressed:text-accent`}
            >
              {view.label}
            </button>
          ))}
        </div>
      ) : null}
      {open ? (
        <PublishedTimetable
          key={open.timetable_id}
          source={source}
          data={data}
          timetable={open}
          onChange={
            data.can_change && !isMaking
              ? () => {
                  edit.change({ starts_on: suggestedStart(data, open), entries: open.entries })
                  setAsked(DRAFT)
                }
              : undefined
          }
        />
      ) : isMaking && hasSubjects ? (
        <DraftEditor data={data} draft={draft} edit={edit} changes={changes} onPublished={setAsked} />
      ) : (
        <SectionCard title="Week" headingId="timetable-week">
          <EmptyBlock
            message={
              isMaking
                ? 'This section has no subjects yet. An administrator adds them in Academic Setup, under Subjects by section.'
                : 'No timetable is published for this section yet.'
            }
          />
        </SectionCard>
      )}
    </div>
  )
}

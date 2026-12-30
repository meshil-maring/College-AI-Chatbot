import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { queryClient } from '../../../lib/queryClient.ts'
import type { TimetableSections } from '../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS, SELECT_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import ClassReadState from '../../faculty/classes/ClassReadState.tsx'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import { EmptyBlock, SectionCard } from '../../student/shared/SectionState.tsx'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import type { TimetablePlace } from '../timetablePlace.ts'
import { timetableSectionsOptions } from '../timetableQueries.ts'
import NoPeriodTimes from './NoPeriodTimes.tsx'
import { searchSections } from './sectionState.ts'
import SectionsTable from './SectionsTable.tsx'

/** The sections whose timetables the viewer makes: all of them, or a Head's own department. */
export default function TimetableSectionsPage({ source, place }: { source: FacultySource; place: TimetablePlace }) {
  const query = useQuery(timetableSectionsOptions(source), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <WorkspacePageHeader
        eyebrow={place.eyebrow}
        title="Timetables"
        description="One weekly timetable for each class section. Nobody sees a draft until you publish it."
        actions={
          <WorkspaceLink href={place.collegeDay} className={BUTTON_CLASS}>
            Period times and holidays
          </WorkspaceLink>
        }
      />
      {data ? (
        <Sections data={data} place={place} />
      ) : (
        <ClassReadState query={query} loading="Loading the timetables…" />
      )}
    </>
  )
}

function Sections({ data, place }: { data: TimetableSections; place: TimetablePlace }) {
  const [search, setSearch] = useState('')
  const shown = searchSections(data.sections, search)
  return (
    <div className="space-y-6">
      {data.schedule_version === 0 ? <NoPeriodTimes place={place} /> : null}
      <SectionCard
        title={data.is_admin ? 'All sections' : 'Sections in your department'}
        headingId="timetable-sections"
      >
        {data.sections.length ? (
          <div className="space-y-3">
            <label className="relative block w-full sm:max-w-xs">
              <span className="sr-only">Search sections</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={search}
                maxLength={128}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by section or program"
                className={`${SELECT_CLASS} w-full pl-9`}
              />
            </label>
            <p className="text-xs text-muted" aria-live="polite">
              {search.trim()
                ? `Showing ${shown.length} of ${data.sections.length} sections`
                : `${data.sections.length} ${data.sections.length === 1 ? 'section' : 'sections'} in terms that have not ended`}
            </p>
            {shown.length ? (
              <SectionsTable sections={shown} today={data.today} place={place} />
            ) : (
              <EmptyBlock message="No sections match this search." />
            )}
          </div>
        ) : (
          <EmptyBlock message="There is no active section in a current or upcoming term." />
        )}
      </SectionCard>
    </div>
  )
}

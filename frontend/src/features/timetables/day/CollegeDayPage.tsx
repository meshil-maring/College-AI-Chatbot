import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import ClassPageHeader from '../../faculty/classes/ClassPageHeader.tsx'
import ClassReadState from '../../faculty/classes/ClassReadState.tsx'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import type { TimetablePlace } from '../timetablePlace.ts'
import { collegeScheduleOptions } from '../timetableQueries.ts'
import DayForm from './DayForm.tsx'
import DaySummary from './DaySummary.tsx'
import Holidays from './Holidays.tsx'

/** Period times, working days and holidays of the whole college. Administrators set them; a Head reads them. */
export default function CollegeDayPage({ source, place }: { source: FacultySource; place: TimetablePlace }) {
  const query = useQuery(collegeScheduleOptions(source), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        eyebrow={place.eyebrow}
        title="Period times and holidays"
        description="One college day for every section. All timetables are made on these periods and days."
        back={{ href: place.sections, label: 'Timetables' }}
      />
      {data ? (
        <div className="space-y-6">
          {data.can_change ? <DayForm source={source} data={data} /> : <DaySummary data={data} />}
          <Holidays source={source} data={data} />
        </div>
      ) : (
        <ClassReadState query={query} loading="Loading the period times…" />
      )}
    </>
  )
}

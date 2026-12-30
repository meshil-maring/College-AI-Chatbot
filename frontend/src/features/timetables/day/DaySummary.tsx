import type { CollegeSchedule } from '../../../types/timetable/classTimetables.ts'
import RecordTable, { CELL_CLASS } from '../../faculty/classes/tables/RecordTable.tsx'
import { Definition, EmptyBlock, SectionCard } from '../../student/shared/SectionState.tsx'
import { clockTime, weekdayName } from '../timetableText.ts'

/** The college day for those who use it but do not set it. */
export default function DaySummary({ data }: { data: CollegeSchedule }) {
  return (
    <SectionCard title="Working days and periods" headingId="college-day">
      {data.schedule_version === 0 ? (
        <EmptyBlock message="The period times are not set yet. An administrator sets them for the whole college." />
      ) : (
        <div className="space-y-4">
          <dl>
            <Definition label="Working days" value={data.working_days.map(weekdayName).join(', ')} />
          </dl>
          <RecordTable label="Table of periods" columns={['Name', 'Starts', 'Ends', 'For']}>
            {data.periods.map((period) => (
              <tr key={period.period_id}>
                <td data-label="Name" className={`${CELL_CLASS} font-medium text-content`}>
                  {period.name}
                </td>
                <td data-label="Starts" className={`${CELL_CLASS} tabular-nums`}>
                  {clockTime(period.starts_at)}
                </td>
                <td data-label="Ends" className={`${CELL_CLASS} tabular-nums`}>
                  {clockTime(period.ends_at)}
                </td>
                <td data-label="For" className={CELL_CLASS}>
                  {period.is_break ? 'Break' : 'Classes'}
                </td>
              </tr>
            ))}
          </RecordTable>
          <p className="text-xs text-muted">Only an administrator changes these times.</p>
        </div>
      )}
    </SectionCard>
  )
}

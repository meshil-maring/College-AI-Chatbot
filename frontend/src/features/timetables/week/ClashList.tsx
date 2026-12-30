import type { SectionTimetable, TimetableClash } from '../../../types/timetable/classTimetables.ts'
import { Badge } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { clashText, placeText } from './clashText.ts'
import type { PeriodPlace } from './weekModel.ts'

/** The first one that leads to its period, to move to when publishing is refused. */
export const FIRST_CLASH = 'first-clash'

/** What does not fit together, the ones that stop publishing first. With `onOpen` each leads to its period. */
export default function ClashList({
  data,
  clashes,
  onOpen,
}: {
  data: SectionTimetable
  clashes: readonly TimetableClash[]
  onOpen?: (place: PeriodPlace) => void
}) {
  return (
    <ul aria-label="Clashes" className="divide-y divide-line">
      {clashes.map((clash, index) => {
        const place = placeText(clash, data.periods)
        return (
          <li key={index} className="space-y-1 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {onOpen ? (
                <button
                  type="button"
                  id={index ? undefined : FIRST_CLASH}
                  onClick={() => onOpen(clash)}
                  className="min-h-10 text-sm font-semibold text-accent underline underline-offset-4"
                >
                  {place}
                </button>
              ) : (
                <span className="text-sm font-semibold text-content">{place}</span>
              )}
              <Badge tone={clash.blocks ? 'danger' : 'warning'}>{clash.blocks ? 'Must be fixed' : 'Warning'}</Badge>
            </div>
            <p className="max-w-prose text-sm text-content">{clashText(clash, data.subjects)}</p>
          </li>
        )
      })}
    </ul>
  )
}

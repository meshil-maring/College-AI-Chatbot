import type { OwnResponsibility } from '../../../types/faculty/ownProfile.ts'
import { EmptyBlock } from '../../student/shared/SectionState.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { classPlacement } from '../classes/classLabels.ts'

const LABEL: Record<OwnResponsibility['responsibility'], string> = {
  head_of_department: 'Head of Department',
  class_in_charge: 'Class In-Charge',
  subject_coordinator: 'Subject Coordinator',
}

/** Current appointments only; an ended one disappears from this list. */
export default function ResponsibilityList({ items }: { items: OwnResponsibility[] | null }) {
  if (!items)
    return (
      <EmptyBlock message="Your responsibilities cannot be shown yet. They need a database update that has not been applied. Contact your administrator." />
    )
  if (!items.length)
    return (
      <EmptyBlock message="None at the moment. You will see it here if you are appointed Head of Department, Class In-Charge or Subject Coordinator." />
    )
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li
          key={`${item.responsibility}:${item.target_code}:${item.section?.academic_section_id ?? ''}`}
          className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-content">{LABEL[item.responsibility]}</p>
            <p className="break-words text-sm text-muted">
              {item.section ? classPlacement(item.section) : `${item.target_name} (${item.target_code})`}
            </p>
          </div>
          <p className="text-xs text-muted">
            Since {formatDay(item.starts_on)}
            {item.planned_end_on ? `, until ${formatDay(item.planned_end_on)}` : ''}
          </p>
        </li>
      ))}
    </ul>
  )
}

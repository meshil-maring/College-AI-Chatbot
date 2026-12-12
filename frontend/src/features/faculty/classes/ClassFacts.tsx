import type { ClassCounts, ClassSectionLabel } from '../../../types/faculty/myClasses.ts'
import { Definition } from '../../student/shared/SectionState.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'

/** The people, dates and student counts above a class or section list. */
export default function ClassFacts({
  item,
  first,
}: {
  item: ClassSectionLabel & ClassCounts
  first?: { label: string; value: string }
}) {
  return (
    <div className="space-y-2">
      <dl className={`grid gap-3 sm:grid-cols-2 ${first ? 'xl:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {first ? <Definition label={first.label} value={first.value} /> : null}
        <Definition label="Class In-Charge" value={item.class_in_charge_name ?? 'Not appointed'} />
        <Definition label="Term dates" value={`${formatDay(item.term_starts_on)} to ${formatDay(item.term_ends_on)}`} />
        <Definition
          label="Students"
          value={`${item.registered_count} registered${
            item.not_registered_count ? ` · ${item.not_registered_count} not registered yet` : ''
          }`}
        />
      </dl>
      {item.not_registered_count ? (
        <p className="text-xs text-muted">
          “Not registered yet” means the student is placed in this section but has not finished Semester Registration.
        </p>
      ) : null}
    </div>
  )
}

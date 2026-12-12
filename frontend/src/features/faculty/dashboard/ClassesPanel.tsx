/** The member's own current and upcoming classes, each opening its student list. */

import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { Presentation } from 'lucide-react'
import type { ClassCounts, ClassSectionLabel, MyClasses } from '../../../types/faculty/myClasses.ts'
import { Badge } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { EmptyBlock } from '../../student/shared/SectionState.tsx'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import { sectionTitle, studentCounts, visibleRows } from '../classes/classLabels.ts'
import ClassReadState from '../classes/ClassReadState.tsx'
import { classSectionPath, markClassPath, subjectClassPath } from '../classes/classRoutes.ts'
import { TeachingState } from '../classes/tables/ClassTable.tsx'

/** My Classes shows the rest. */
const ROW_LIMIT = 6

function ClassRow({
  title,
  href,
  markHref,
  item,
  badge,
}: {
  title: string
  /** Missing while the class does not open yet. */
  href?: string
  /** Present while the member teaches the class, so today's class is one step away. */
  markHref?: string
  item: ClassSectionLabel & ClassCounts
  badge?: ReactNode
}) {
  const place = `${sectionTitle(item)} · ${item.semester_name}`
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-content">
          {href ? (
            <WorkspaceLink
              href={href}
              label={`${title}, ${place}`}
              className="rounded-sm text-accent underline-offset-4 hover:underline"
            >
              {title}
            </WorkspaceLink>
          ) : (
            title
          )}
        </p>
        <p className="break-words text-sm text-muted">{place}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-muted">
        {badge}
        {studentCounts(item)}
        {markHref ? (
          <WorkspaceLink
            href={markHref}
            label={`Mark attendance: ${title}, ${place}`}
            className="inline-flex min-h-10 items-center rounded-sm px-1 text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            Mark attendance
          </WorkspaceLink>
        ) : null}
      </div>
    </li>
  )
}

function ClassRows({ data }: { data: MyClasses }) {
  const teaching = visibleRows(data.teaching, false)
  const inCharge = visibleRows(data.sections, false).filter((item) => item.is_in_charge)
  if (!teaching.length && !inCharge.length)
    return (
      <EmptyBlock message="You have no classes of your own this term. One appears here when you are assigned to teach it or appointed Class In-Charge." />
    )
  const rows = [
    ...inCharge.map((item) => (
      <ClassRow
        key={item.academic_section_id}
        title="Your section"
        href={classSectionPath(item.academic_section_id)}
        item={item}
        badge={<Badge tone="accent">Class In-Charge</Badge>}
      />
    )),
    ...teaching.map((item) => (
      <ClassRow
        key={item.academic_offering_id}
        title={`${item.subject_name} (${item.subject_code})`}
        href={item.can_open ? subjectClassPath(item.academic_offering_id) : undefined}
        markHref={
          item.can_open && item.status === 'active' && item.period === 'current'
            ? markClassPath(item.academic_offering_id)
            : undefined
        }
        item={item}
        badge={<TeachingState item={item} />}
      />
    )),
  ]
  const hidden = rows.length - ROW_LIMIT
  return (
    <>
      <ul className="divide-y divide-line">{rows.slice(0, ROW_LIMIT)}</ul>
      {hidden > 0 ? <p className="mt-3 text-xs text-muted">{hidden} more in My Classes.</p> : null}
    </>
  )
}

export default function ClassesPanel({
  query,
  onViewAll,
}: {
  query: UseQueryResult<MyClasses>
  onViewAll: () => void
}) {
  return (
    <DashboardPanel
      icon={Presentation}
      title="Your classes"
      headingId="dashboard-classes"
      action={<ViewAllButton onClick={onViewAll} />}
    >
      {query.data && !query.isError ? (
        <ClassRows data={query.data} />
      ) : (
        <ClassReadState query={query} loading="Loading your classes…" />
      )}
    </DashboardPanel>
  )
}

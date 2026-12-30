/**
 * Faculty home: a read-only overview built from the same cached reads as the
 * pages it links to. Every number comes from the server. A part the member may
 * not read is left out, and one failing read never hides the others.
 */

import { useQuery } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { queryClient } from '../../../lib/queryClient.ts'
import type { MyClasses } from '../../../types/faculty/myClasses.ts'
import { noticesRead } from '../../notices/noticesRead.ts'
import NoticeSummary from '../../notices/NoticeSummary.tsx'
import DashboardHeader from '../../workspace/dashboard/DashboardHeader.tsx'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import { termTitle } from '../classes/classLabels.ts'
import { myClassesOptions } from '../classes/classQueries.ts'
import { useFacultySource, type FacultySource } from '../shared/facultySource.ts'
import { memberNoticesOptions, ownProfileOptions } from '../shared/memberQueries.ts'
import type { FacultyNavItem, FacultyView } from '../workspace/facultyNavigation.ts'
import ClassesPanel from './ClassesPanel.tsx'
import DecisionsPanel from './DecisionsPanel.tsx'
import FacultyStats from './FacultyStats.tsx'
import TodayPanel from './TodayPanel.tsx'
import { useWaitingDecisions } from './useWaitingDecisions.ts'

interface Props {
  /** The views this member may open; the dashboard shows only their content. */
  navigation: readonly FacultyNavItem[]
  onNavigate: (view: FacultyView) => void
}

export default function FacultyDashboard(props: Props) {
  const source = useFacultySource()
  if (!source) return <p role="status">Your dashboard is unavailable for this account.</p>
  return <Dashboard source={source} {...props} />
}

/** The running term, when every current class belongs to the same one. */
function currentTerm(data: MyClasses | undefined) {
  const rows = data ? [...data.teaching, ...data.sections, ...data.department_classes] : []
  const terms = new Set(rows.filter((row) => row.period === 'current').map(termTitle))
  return terms.size === 1 ? [...terms][0] : null
}

function Dashboard({ source, navigation, onNavigate }: Props & { source: FacultySource }) {
  const can = (view: FacultyView) => navigation.some((item) => item.key === view)
  const isHead = can('teaching')
  const profile = useQuery(ownProfileOptions(source), queryClient)
  const classes = useQuery({ ...myClassesOptions(source), enabled: can('classes') }, queryClient)
  const decisions = useWaitingDecisions(source, isHead)
  return (
    <div className="space-y-5">
      <DashboardHeader
        name={profile.data?.name}
        description="Your classes, notices and requests in one place."
        term={currentTerm(classes.data)}
      />
      <FacultyStats profile={profile} classes={can('classes') ? classes : null} decisions={isHead ? decisions : null} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {can('classes') ? (
          <div className="min-w-0 space-y-5">
            <TodayPanel source={source} onViewWeek={() => onNavigate('my-timetable')} />
            <ClassesPanel query={classes} onViewAll={() => onNavigate('classes')} />
          </div>
        ) : null}
        <div className="min-w-0 space-y-5">
          {isHead ? (
            <DecisionsPanel
              decisions={decisions}
              onOpenTransfers={() => onNavigate('transfers')}
              onOpenTeaching={() => onNavigate('teaching')}
            />
          ) : null}
          {can('notices') ? <RecentNotices source={source} onViewAll={() => onNavigate('notices')} /> : null}
        </div>
      </div>
    </div>
  )
}

function RecentNotices({ source, onViewAll }: { source: FacultySource; onViewAll: () => void }) {
  const query = useQuery(memberNoticesOptions(source), queryClient)
  return (
    <DashboardPanel
      icon={Megaphone}
      title="Recent notices"
      headingId="dashboard-notices"
      action={<ViewAllButton onClick={onViewAll} />}
    >
      <NoticeSummary notices={noticesRead(query)} />
    </DashboardPanel>
  )
}

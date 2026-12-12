/** The three most recent published notices, linking to the Notices page. */

import { Megaphone } from 'lucide-react'
import { getMyNotices } from '../../../services/students/studentApi.ts'
import NoticeSummary, { SUMMARY_LIMIT } from '../../notices/NoticeSummary.tsx'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import { useStudentResource } from '../shared/useStudentResource.ts'

function NoticeList() {
  const notices = useStudentResource(
    (token) => getMyNotices(token, SUMMARY_LIMIT),
    'Unable to load notices.',
    '',
    'dashboard-notices',
  )
  return <NoticeSummary notices={notices} />
}

export default function RecentNotices({ enabled, onViewAll }: { enabled: boolean; onViewAll: () => void }) {
  return (
    <DashboardPanel
      icon={Megaphone}
      title="Recent Notices"
      headingId="dashboard-notices"
      action={enabled ? <ViewAllButton onClick={onViewAll} /> : undefined}
    >
      {enabled ? <NoticeList /> : <p className="text-sm text-muted">Notices are unavailable for this account.</p>}
    </DashboardPanel>
  )
}

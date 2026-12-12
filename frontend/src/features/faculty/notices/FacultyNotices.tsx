import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import NoticesPanel from '../../notices/NoticesPanel.tsx'
import { noticesRead } from '../../notices/noticesRead.ts'
import { SectionCard } from '../../student/shared/SectionState.tsx'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import { useFacultySource, type FacultySource } from '../shared/facultySource.ts'
import { memberNoticesOptions } from '../shared/memberQueries.ts'

/** The institution's published notices, the same ones students see. */
export default function FacultyNotices() {
  const source = useFacultySource()
  return (
    <>
      <WorkspacePageHeader
        eyebrow="Faculty workspace"
        title="Notices"
        description="Announcements published by your institution. Pinned notices come first."
      />
      {source ? <NoticeList source={source} /> : <p role="status">Notices are unavailable for this account.</p>}
    </>
  )
}

function NoticeList({ source }: { source: FacultySource }) {
  const query = useQuery(memberNoticesOptions(source), queryClient)
  return (
    <SectionCard title="Notices from your institution" headingId="faculty-notices">
      <NoticesPanel notices={noticesRead(query)} />
    </SectionCard>
  )
}

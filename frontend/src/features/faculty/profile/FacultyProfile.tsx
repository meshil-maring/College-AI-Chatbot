import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import type { OwnMemberProfile } from '../../../types/faculty/ownProfile.ts'
import { FACULTY_EMPLOYMENT } from '../../admin/staff-faculty/invitations/add-member/memberDraft.ts'
import { Definition, EmptyBlock, ErrorBlock, LoadingBlock, SectionCard } from '../../student/shared/SectionState.tsx'
import { formatText } from '../../student/shared/studentFormat.ts'
import { formatDay } from '../../teaching/teachingLabels.ts'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import { useFacultySource, type FacultySource } from '../shared/facultySource.ts'
import { ownProfileOptions } from '../shared/memberQueries.ts'
import ResponsibilityList from './ResponsibilityList.tsx'

/** The signed-in Faculty member's employee profile. Administrators keep it; this page only shows it. */
export default function FacultyProfile() {
  const source = useFacultySource()
  return (
    <>
      <WorkspacePageHeader
        eyebrow="Faculty workspace"
        title="Profile"
        description="Your details as your institution has recorded them. Ask your administrator to correct anything that is wrong."
      />
      {source ? (
        <ProfileSections source={source} />
      ) : (
        <p role="status">Your profile is unavailable for this account.</p>
      )}
    </>
  )
}

function ProfileSections({ source }: { source: FacultySource }) {
  const query = useQuery(ownProfileOptions(source), queryClient)
  if (query.isError) return <ErrorBlock message={query.error.message} onRetry={() => void query.refetch()} />
  if (!query.data) return <LoadingBlock label="Loading your profile…" />
  return (
    <div className="space-y-6">
      <SectionCard title="Your details" headingId="profile-details">
        <PersonalDetails profile={query.data} />
      </SectionCard>
      <SectionCard title="Responsibilities" headingId="profile-responsibilities">
        <ResponsibilityList items={query.data.responsibilities} />
      </SectionCard>
      <SectionCard title="Qualification and employment" headingId="profile-employment">
        <Employment profile={query.data} />
      </SectionCard>
    </div>
  )
}

function PersonalDetails({ profile }: { profile: OwnMemberProfile }) {
  const { common } = profile
  return (
    <>
      {common ? null : (
        <p role="status" className="mb-3 text-sm text-warning">
          Your employee details have not been added yet. Ask your administrator to complete them.
        </p>
      )}
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Definition label="Name" value={formatText(profile.name)} />
        <Definition label="Email" value={formatText(profile.email)} />
        <Definition label="Phone" value={formatText(common?.phone)} />
        <Definition label="Employee ID" value={formatText(common?.employee_id)} />
        <Definition label="Designation" value={formatText(common?.designation)} />
        <Definition label="Joining date" value={formatText(formatDay(common?.joining_date ?? null))} />
        <Definition label="Department" value={formatText(profile.primary_department?.name)} />
        {profile.additional_departments.length ? (
          <Definition
            label="Additional departments"
            value={profile.additional_departments.map((item) => item.name).join(', ')}
          />
        ) : null}
      </dl>
    </>
  )
}

function Employment({ profile }: { profile: OwnMemberProfile }) {
  const details = profile.faculty
  if (!details) return <EmptyBlock message="Your qualification and employment details have not been added yet." />
  const ended = profile.employment_status === 'contract_ended'
  const years = details.experience_years
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <Definition label="Qualification" value={formatText(details.qualification)} />
      <Definition label="Specialization" value={formatText(details.specialization)} />
      <Definition
        label="Experience"
        value={formatText(typeof years === 'number' ? `${years} ${years === 1 ? 'year' : 'years'}` : null)}
      />
      <Definition label="Employment type" value={FACULTY_EMPLOYMENT[details.employment_type]} />
      <Definition label="Employed since" value={formatDay(details.employment_start_date)} />
      {details.contract_end_date ? (
        <Definition label={ended ? 'Contract ended' : 'Contract ends'} value={formatDay(details.contract_end_date)} />
      ) : null}
    </dl>
  )
}

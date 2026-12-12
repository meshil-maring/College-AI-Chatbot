import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Presentation } from 'lucide-react'
import { queryClient } from '../../../lib/queryClient.ts'
import type { MyClasses } from '../../../types/faculty/myClasses.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { SectionCard } from '../../student/shared/SectionState.tsx'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import type { FacultySource } from '../shared/facultySource.ts'
import { visibleRows } from './classLabels.ts'
import { myClassesOptions } from './classQueries.ts'
import ClassReadState from './ClassReadState.tsx'
import ClassTable from './tables/ClassTable.tsx'
import SectionTable from './tables/SectionTable.tsx'

/** The classes a Faculty member teaches and the sections they look after. */
export default function MyClassesPage({ source }: { source: FacultySource }) {
  const query = useQuery(myClassesOptions(source), queryClient)
  return (
    <>
      <WorkspacePageHeader
        eyebrow="Faculty workspace"
        title="My Classes"
        description="The classes you teach and the sections you look after, with their student lists."
      />
      {query.data && !query.isError ? (
        <ClassLists data={query.data} />
      ) : (
        <ClassReadState query={query} loading="Loading your classes…" />
      )}
    </>
  )
}

function ClassLists({ data }: { data: MyClasses }) {
  const [showEarlier, setShowEarlier] = useState(false)
  const all = [...data.teaching, ...data.sections, ...data.department_classes]
  const earlier = all.filter((item) => item.period === 'earlier').length
  const teaching = visibleRows(data.teaching, showEarlier)
  const sections = visibleRows(data.sections, showEarlier)
  const inCharge = sections.filter((item) => item.is_in_charge)
  const department = sections.filter((item) => item.is_head)
  const departmentSubjects = visibleRows(data.department_classes, showEarlier)

  if (!all.length) return <NoClasses />
  return (
    <div className="space-y-6">
      {earlier ? (
        <button type="button" onClick={() => setShowEarlier((value) => !value)} className={BUTTON_CLASS}>
          {showEarlier ? 'Hide earlier terms' : `Show earlier terms (${earlier})`}
        </button>
      ) : null}
      {earlier === all.length && !showEarlier ? (
        <p className="text-sm text-muted">You have no classes in the current term or an upcoming one.</p>
      ) : null}
      {teaching.length ? (
        <SectionCard title="Classes you teach" headingId="classes-taught">
          <ClassTable label="Table of classes you teach" rows={teaching} showSection />
        </SectionCard>
      ) : null}
      {inCharge.length ? (
        <SectionCard title="You are the Class In-Charge" headingId="classes-in-charge">
          <SectionTable label="Table of sections you are in charge of" rows={inCharge} />
        </SectionCard>
      ) : null}
      {department.length ? (
        <SectionCard title="Sections in your department" headingId="classes-department">
          <SectionTable label="Table of sections in your department" rows={department} showInCharge />
        </SectionCard>
      ) : null}
      {departmentSubjects.length ? (
        <SectionCard title="Your department’s subjects in other departments" headingId="classes-department-subjects">
          <ClassTable
            label="Table of your department’s subjects in other departments"
            rows={departmentSubjects}
            showSection
            showTeachers
          />
        </SectionCard>
      ) : null}
    </div>
  )
}

function NoClasses() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface px-4 py-12 text-center">
      <Presentation aria-hidden="true" className="size-8 text-muted" />
      <h2 className="text-section font-semibold text-content">No classes yet</h2>
      <p className="max-w-[60ch] text-sm text-muted">
        A class appears here when you are assigned to teach a subject or appointed Class In-Charge of a section. Ask
        your Head of Department or administrator if one is missing.
      </p>
    </div>
  )
}

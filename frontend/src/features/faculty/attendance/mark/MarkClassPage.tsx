import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../../lib/queryClient.ts'
import { EmptyBlock } from '../../../student/shared/SectionState.tsx'
import ClassPageHeader from '../../classes/ClassPageHeader.tsx'
import ClassReadState from '../../classes/ClassReadState.tsx'
import { classAttendancePath } from '../../classes/classRoutes.ts'
import type { FacultySource } from '../../shared/facultySource.ts'
import { accessNote, attendanceSubject } from '../attendanceText.ts'
import { classRegisterOptions } from '../attendanceQueries.ts'
import MarkClassForm from './MarkClassForm.tsx'

/** Attendance of one class just held: its day and a mark for every student. */
export default function MarkClassPage({ source, offeringId }: { source: FacultySource; offeringId: string }) {
  const query = useQuery(classRegisterOptions(source, offeringId), queryClient)
  const data = query.isError ? undefined : query.data
  const body = () => {
    if (!data) return <ClassReadState query={query} loading="Loading the class…" />
    if (!data.editable_from || !data.editable_until) return <EmptyBlock message={accessNote(data)} />
    if (!data.students.some((student) => student.joined_on))
      return (
        <EmptyBlock message="Nobody has registered for this subject yet. Students appear here when they finish Semester Registration." />
      )
    return <MarkClassForm source={source} register={data} from={data.editable_from} until={data.editable_until} />
  }
  return (
    <>
      <ClassPageHeader
        title="Mark attendance"
        description={data && attendanceSubject(data)}
        back={{ href: classAttendancePath(offeringId), label: 'Attendance' }}
      />
      {body()}
    </>
  )
}

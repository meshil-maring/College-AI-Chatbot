import type { ClassSectionLabel } from '../../../types/faculty/myClasses.ts'

interface TitledSubject extends Pick<ClassSectionLabel, 'batch_name' | 'section_name'> {
  subject_name: string
  subject_code: string
  is_enrolled: boolean
}

/** "Programming (CS101)", and where it was taken when the student has left that section. */
export default function SubjectTitle({ id, subject }: { id: string; subject: TitledSubject }) {
  return (
    <div className="min-w-0">
      <h3 id={id} className="text-sm font-semibold break-words text-content">
        {subject.subject_name} ({subject.subject_code})
      </h3>
      {subject.is_enrolled ? null : (
        <p className="text-xs break-words text-muted">
          From {subject.batch_name} · {subject.section_name}, a section you have left
        </p>
      )}
    </div>
  )
}

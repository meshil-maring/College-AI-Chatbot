import { useState, type ReactNode } from 'react'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { SectionCard } from './SectionState.tsx'
import type { SubjectTerm } from './subjectTerms.ts'

/** The subjects of the first term; the other terms stay out of the way until asked for. */
export default function TermSections<Subject extends { academic_offering_id: string }>({
  terms,
  name,
  children,
}: {
  terms: readonly SubjectTerm<Subject>[]
  /** What the subjects show, such as "attendance"; part of each heading's id. */
  name: string
  /** One subject, as a list item. */
  children: (subject: Subject) => ReactNode
}) {
  const [showOthers, setShowOthers] = useState(false)
  const others = terms.length - 1
  return (
    <>
      {(showOthers ? terms : terms.slice(0, 1)).map((term, index) => (
        <SectionCard key={term.title} title={term.title} headingId={`${name}-term-${index}`}>
          <ul className="divide-y divide-line">{term.subjects.map(children)}</ul>
        </SectionCard>
      ))}
      {others > 0 ? (
        <button type="button" onClick={() => setShowOthers(!showOthers)} className={BUTTON_CLASS}>
          {showOthers ? 'Hide other terms' : `Show other terms (${others})`}
        </button>
      ) : null}
    </>
  )
}

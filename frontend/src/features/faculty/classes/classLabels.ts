import type { ClassCounts, ClassSectionLabel, ClassStudent } from '../../../types/faculty/myClasses.ts'

export const sectionTitle = (item: ClassSectionLabel) => `${item.batch_name} · ${item.section_name}`

export const termTitle = (item: ClassSectionLabel) => `${item.term_name} ${item.academic_year_name}`

/** Where the class sits: batch and section, program semester and dated term. */
export function classPlacement(item: ClassSectionLabel) {
  return `${sectionTitle(item)} · ${item.semester_name} · ${termTitle(item)}`
}

/** "38 registered · 2 not registered yet" */
export function studentCounts(item: ClassCounts) {
  const waiting = item.not_registered_count ? ` · ${item.not_registered_count} not registered yet` : ''
  return `${item.registered_count} registered${waiting}`
}

export const peopleList = (names: readonly string[]) => names.join(', ')

/** Current and upcoming terms first; earlier terms follow only when asked for. */
export function visibleRows<Row extends ClassSectionLabel>(rows: readonly Row[], showEarlier: boolean): Row[] {
  const open = rows.filter((row) => row.period !== 'earlier')
  return showEarlier ? [...open, ...rows.filter((row) => row.period === 'earlier')] : open
}

type Searchable = Pick<ClassStudent, 'name' | 'register_number' | 'university_roll_number'> & { email?: string | null }

/** Match a student by name, register number, university roll number or, where a list has it, email. */
export function searchStudents<Row extends Searchable>(students: readonly Row[], search: string): readonly Row[] {
  const needle = search.trim().toLowerCase()
  if (!needle) return students
  return students.filter((student) =>
    [student.name, student.register_number, student.university_roll_number, student.email].some((value) =>
      value?.toLowerCase().includes(needle),
    ),
  )
}

/** "Aarav Rao, Aditi Iyer and 3 more" */
export function someNames(students: readonly { name: string }[]) {
  const named = students.slice(0, 2).map((student) => student.name)
  const more = students.length - named.length
  return more ? `${named.join(', ')} and ${more} more` : named.join(' and ')
}

/** "3 students still need a mark: Aarav Rao, Aditi Iyer and 1 more." */
export function missingMarks(students: readonly { name: string }[]) {
  if (students.length === 1) return `${students[0].name} still needs a mark.`
  return `${students.length} students still need a mark: ${someNames(students)}.`
}

import type { ListedTimetable } from '../../../types/timetable/classTimetables.ts'
import type { BadgeTone } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { sectionTitle } from '../../faculty/classes/classLabels.ts'
import { formatDay } from '../../teaching/teachingLabels.ts'

/** Where a section's timetable stands, in words. */
export function sectionBadges(item: ListedTimetable, today: string): { tone: BadgeTone; text: string }[] {
  const badges: { tone: BadgeTone; text: string }[] = []
  if (item.published_from)
    badges.push(
      item.published_from > today
        ? { tone: 'info', text: `Starts ${formatDay(item.published_from)}` }
        : { tone: 'success', text: 'Published' },
    )
  if (item.has_draft) badges.push({ tone: 'warning', text: 'Draft' })
  if (!badges.length) badges.push({ tone: 'neutral', text: 'Not made yet' })
  if (item.clash_count)
    badges.push({ tone: 'danger', text: item.clash_count === 1 ? '1 clash' : `${item.clash_count} clashes` })
  return badges
}

/** Match a section by its name, batch, program, semester or department. */
export function searchSections(sections: readonly ListedTimetable[], search: string) {
  const words = search.trim().toLowerCase().split(/\s+/)
  return sections.filter((item) => {
    const text = [sectionTitle(item), item.program_name, item.semester_name, item.department_name]
      .join(' ')
      .toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

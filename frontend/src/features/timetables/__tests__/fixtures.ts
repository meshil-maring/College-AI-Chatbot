import type {
  CollegeDay,
  CollegeSchedule,
  ListedTimetable,
  SectionTimetable,
  Timetable,
  TimetableClash,
  TimetableEntry,
  TimetableSections,
  TimetableSubject,
} from '../../../types/timetable/classTimetables.ts'
import { section, SECTION, TENANT } from '../../faculty/classes/__tests__/fixtures.ts'
import type { TimetablePlace } from '../timetablePlace.ts'

/** A Wednesday; the next Monday is 21 December. */
export const TODAY = '2026-12-16'
export const SOURCE = { scope: 'scope-1', institutionId: TENANT, token: 'jwt' }
let signedIn = 1
/** Signs in anew, so that edits a test left unsaved are not kept for the next one. */
export const signInAgain = () => void (SOURCE.scope = `scope-${++signedIn}`)
export const PLACE: TimetablePlace = {
  eyebrow: 'Academic Setup',
  setsCollegeDay: true,
  sections: '/timetables',
  collegeDay: '/timetables/periods',
  section: (id) => `/timetables/${id}`,
}

const period = (period_id: string, name: string, starts_at: string, ends_at: string, is_break = false) => ({
  period_id,
  name,
  starts_at,
  ends_at,
  is_break,
})
const DAY: CollegeDay = {
  time_zone: 'Asia/Kolkata',
  today: TODAY,
  schedule_version: 3,
  working_days: [1, 2, 3],
  periods: [
    period('p1', 'Period 1', '09:00', '10:00'),
    period('p2', 'Period 2', '10:00', '11:00'),
    period('lunch', 'Lunch', '11:00', '11:30', true),
    period('p3', 'Period 3', '11:30', '12:30'),
  ],
}

export const schedule = (changes: Partial<CollegeSchedule> = {}): CollegeSchedule => ({
  ...DAY,
  institution_id: TENANT,
  can_change: true,
  used_weekdays: [],
  used_period_ids: [],
  holidays: [],
  ...changes,
})

function label() {
  const { registered_count: _r, not_registered_count: _n, is_in_charge: _i, is_head: _h, ...rest } = section()
  return rest
}

export const listed = (changes: Partial<ListedTimetable> = {}): ListedTimetable => ({
  ...label(),
  department_name: 'Computer Science',
  has_draft: false,
  published_from: null,
  clash_count: 0,
  ...changes,
})

export const sections = (items: ListedTimetable[], changes: Partial<TimetableSections> = {}): TimetableSections => ({
  ...DAY,
  institution_id: TENANT,
  is_admin: true,
  sections: items,
  ...changes,
})

const subject = (
  academic_offering_id: string,
  subject_name: string,
  changes: Partial<TimetableSubject> = {},
): TimetableSubject => ({
  academic_offering_id,
  subject_code: academic_offering_id.toUpperCase(),
  subject_name,
  is_required: true,
  is_active: true,
  teacher_names: [`${subject_name} Teacher`],
  ...changes,
})
export const SUBJECTS = [
  subject('prog', 'Programming'),
  subject('calc', 'Calculus', { teacher_names: [] }),
  subject('art', 'Art', { is_required: false }),
  subject('music', 'Music', { is_required: false }),
]

export const entry = (
  weekday: number,
  period_id: string,
  academic_offering_id: string,
  room: string | null = null,
  for_group = false,
): TimetableEntry => ({ weekday, period_id, academic_offering_id, room, for_group })

export const clash = (changes: Partial<TimetableClash> = {}): TimetableClash => ({
  kind: 'teacher',
  blocks: true,
  weekday: 1,
  period_id: 'p1',
  academic_offering_id: 'prog',
  room: null,
  teacher_name: 'Programming Teacher',
  student_count: null,
  first_day: '2026-12-21',
  other: {
    academic_offering_id: 'elsewhere',
    subject_code: 'DBMS',
    subject_name: 'Databases',
    section_name: 'Section B',
    batch_name: 'CSE 2026',
  },
  ...changes,
})

export const timetable = (changes: Partial<Timetable> = {}): Timetable => ({
  timetable_id: 'draft-1',
  status: 'draft',
  starts_on: '2026-12-21',
  ends_on: null,
  changed_by_name: 'Asha Admin',
  changed_at: '2026-12-15T06:00:00Z',
  published_by_name: null,
  published_at: null,
  entries: [entry(1, 'p1', 'prog', 'Lab 1')],
  clashes: [],
  ...changes,
})

/** One in use since the start of the term. */
export const inUse = (changes: Partial<Timetable> = {}): Timetable =>
  timetable({
    timetable_id: 'current-1',
    status: 'current',
    starts_on: '2026-08-01',
    ends_on: '2027-01-29',
    published_by_name: 'Asha Admin',
    published_at: '2026-07-30T06:00:00Z',
    entries: [entry(1, 'p1', 'prog', 'Lab 1'), entry(2, 'p2', 'calc')],
    ...changes,
  })

export const sheet = (timetables: Timetable[] = [], changes: Partial<SectionTimetable> = {}): SectionTimetable => ({
  ...label(),
  ...DAY,
  institution_id: TENANT,
  can_change: true,
  version: timetables.length,
  timetables,
  subjects: SUBJECTS,
  ...changes,
})

export const saved = (version: number, timetable_id = 'draft-1') => ({ institution_id: TENANT, timetable_id, version })
export { SECTION, TENANT }

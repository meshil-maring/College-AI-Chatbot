import { describe, expect, it } from 'vitest'
import { clashText, openClashes, placeText } from '../week/clashText.ts'
import { publishText, weekProblem } from '../week/draft/draftText.ts'
import {
  classPeriods,
  isAvailable,
  isSameWeek,
  runLength,
  setCells,
  startDays,
  suggestedStart,
} from '../week/weekModel.ts'
import { clash, entry, inUse, sheet, SUBJECTS, timetable } from './fixtures.ts'

const data = sheet()
const periods = classPeriods(data)
const prog = { academic_offering_id: 'prog', room: 'Lab 1', for_group: false }

describe('the week', () => {
  it('puts the same classes in several periods and leaves the rest', () => {
    const before = [entry(1, 'p1', 'calc'), entry(1, 'p2', 'calc'), entry(2, 'p1', 'calc')]
    expect(setCells(before, 1, ['p1', 'p2'], [prog])).toEqual([
      entry(2, 'p1', 'calc'),
      entry(1, 'p1', 'prog', 'Lab 1'),
      entry(1, 'p2', 'prog', 'Lab 1'),
    ])
    expect(setCells(before, 1, ['p1'], [])).toEqual([entry(1, 'p2', 'calc'), entry(2, 'p1', 'calc')])
  })

  it('is the same in any order, and not with another room, group or start day', () => {
    const week = { starts_on: '2026-12-21', entries: [entry(1, 'p1', 'prog'), entry(1, 'p2', 'calc')] }
    expect(isSameWeek(week, { ...week, entries: [...week.entries].reverse() })).toBe(true)
    expect(isSameWeek(week, { ...week, starts_on: '2026-12-22' })).toBe(false)
    expect(isSameWeek(week, { ...week, entries: [entry(1, 'p1', 'prog', 'A'), entry(1, 'p2', 'calc')] })).toBe(false)
    expect(isSameWeek(week, { ...week, entries: [entry(1, 'p1', 'prog'), entry(1, 'p2', 'calc', null, true)] })).toBe(
      false,
    )
  })

  it('counts how long a class runs, over a break too', () => {
    const lab = ['p1', 'p2', 'p3'].map((id) => entry(1, id, 'prog', 'Lab 1'))
    expect(runLength(lab, { weekday: 1, period_id: 'p1' }, periods)).toBe(3)
    expect(runLength(lab, { weekday: 1, period_id: 'p2' }, periods)).toBe(2)
    expect(runLength([lab[0], entry(1, 'p2', 'calc')], { weekday: 1, period_id: 'p1' }, periods)).toBe(1)
    expect(runLength([], { weekday: 1, period_id: 'p1' }, periods)).toBe(1)
  })

  it('knows which subjects, periods and days are still there', () => {
    expect(isAvailable(data, entry(1, 'p1', 'prog'))).toBe(true)
    expect(isAvailable(data, entry(6, 'p1', 'prog'))).toBe(false)
    expect(isAvailable(data, entry(1, 'lunch', 'prog'))).toBe(false)
    expect(isAvailable(data, entry(1, 'p1', 'gone'))).toBe(false)
    const without = sheet([], { subjects: [{ ...SUBJECTS[0], is_active: false }] })
    expect(isAvailable(without, entry(1, 'p1', 'prog'))).toBe(false)
  })
})

describe('the start day', () => {
  it('is in the term and not before today', () => {
    expect(startDays(data)).toEqual({ first: '2026-12-16', last: '2027-01-29' })
    expect(startDays({ ...data, term_starts_on: '2027-01-05' }).first).toBe('2027-01-05')
  })

  it.each([
    ['the first possible day for a first timetable', sheet(), undefined, '2026-12-16'],
    ['next Monday while one is in use', sheet([inUse()]), inUse(), '2026-12-21'],
    ['a week later on a Monday', sheet([inUse()], { today: '2026-12-21' }), inUse(), '2026-12-28'],
    [
      'the first possible day when the term ends sooner',
      sheet([inUse()], { term_ends_on: '2026-12-18' }),
      inUse(),
      '2026-12-16',
    ],
    [
      'the same day as one that has not begun',
      sheet([inUse()]),
      timetable({ status: 'upcoming', starts_on: '2027-01-11' }),
      '2027-01-11',
    ],
  ])('is offered as %s', (_what, page, from, day) => {
    expect(suggestedStart(page, from)).toBe(day)
  })
})

describe('what is wrong, in words', () => {
  it.each([
    [{}, /^Programming Teacher also teaches Databases in CSE 2026 · Section B\. First on .*21.*2026\.$/],
    [{ other: { ...clash().other!, subject_code: 'PROG' } }, /If it is one combined class, give both the same room\.$/],
    [
      { other: { ...clash().other!, academic_offering_id: 'calc', subject_name: 'Calculus' } },
      /^Programming Teacher teaches both Programming and Calculus\.$/,
    ],
    [{ kind: 'room', blocks: false, room: 'Lab 1' }, /^The room Lab 1 is also used for Databases in CSE 2026/],
    [
      { kind: 'section', other: { ...clash().other!, subject_name: 'Calculus' } },
      /^Programming and Calculus are at the same time\./,
    ],
    [
      {
        kind: 'students',
        academic_offering_id: 'art',
        student_count: 1,
        other: { ...clash().other!, subject_name: 'Music' },
      },
      /^1 student takes both Art and Music\.$/,
    ],
    [{ kind: 'unavailable', other: null }, /^This section no longer has Programming/],
  ] as const)('explains a clash %#', (changes, text) => {
    expect(clashText(clash(changes), SUBJECTS)).toMatch(text)
  })

  it('names the period and leaves out clashes whose period has changed since', () => {
    expect(placeText({ weekday: 2, period_id: 'p3' }, data.periods)).toBe('Tuesday, Period 3')
    const draft = timetable({ clashes: [clash()] })
    expect(openClashes(draft, draft.entries)).toHaveLength(1)
    expect(openClashes(draft, [entry(1, 'p1', 'prog', 'Lab 2')])).toEqual([])
    expect(openClashes(null, [])).toEqual([])
  })

  it('refuses a day outside the term and a subject that is gone', () => {
    const week = { starts_on: '2026-12-21', entries: [entry(1, 'p1', 'prog')] }
    expect(weekProblem(data, week)).toBeNull()
    expect(weekProblem(data, { ...week, starts_on: '2026-12-15' })?.problem).toMatch(/^Choose a start day from /)
    expect(weekProblem(data, { ...week, starts_on: '' })?.field).toBe('timetable-start')
    expect(weekProblem(data, { ...week, entries: [entry(2, 'p2', 'gone')] })?.problem).toMatch(
      /^Tuesday, Period 2: this subject is no longer available/,
    )
  })

  it('says what publishing replaces and what is still missing', () => {
    const week = { starts_on: '2026-12-21', entries: SUBJECTS.map((item) => entry(1, 'p1', item.academic_offering_id)) }
    expect(publishText(data, week, 0)).toMatch(/^Teachers and students see it, and it holds from .*2026\.$/)
    const later = timetable({ timetable_id: 'later', status: 'upcoming', starts_on: '2027-01-11' })
    expect(publishText(sheet([inUse(), later]), week, 0)).toMatch(
      /The timetable in use now ends the day before\. It also replaces the one that was to start on .*11.*2027\.$/,
    )
    expect(publishText(sheet([inUse({ starts_on: '2026-12-21' })]), { ...week, entries: [] }, 2)).toMatch(
      /It replaces the timetable in use now\. No class yet for Programming, Calculus, Art, Music\. 2 warnings do not stop it\.$/,
    )
  })
})

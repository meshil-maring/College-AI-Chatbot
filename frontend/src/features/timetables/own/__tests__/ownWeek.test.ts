import { afterEach, describe, expect, it, vi } from 'vitest'
import { dayCells, isFromAnotherDay, weekColumns } from '../ownWeek.ts'
import { ownClass, ownTimetable, PERIODS } from './fixtures.ts'

const columnsOf = (week = ownTimetable()) => weekColumns(week).map((column) => column.name)
const cellsOf = (classes: ReturnType<typeof ownClass>[]) => {
  const week = ownTimetable({ 1: classes })
  return dayCells(week.days[0], weekColumns(week)).map((cell) => [
    cell.span,
    `${cell.starts_at}-${cell.ends_at}`,
    ...cell.classes.map((item) => item.subject_name),
  ])
}

describe('the periods of a week', () => {
  it('gives each period a column and leaves breaks out', () => {
    expect(columnsOf()).toEqual(['Period 1', 'Period 2', 'Period 3'])
  })

  it('keeps a class of an earlier week whose period was taken out or became a break since', () => {
    const gone = ownClass('Drawing', ['old'], { period_names: ['Evening'], starts_at: '16:00', ends_at: '17:00' })
    expect(columnsOf(ownTimetable({ 1: [ownClass('Maths', ['lunch']), gone], 2: [gone] }))).toEqual([
      'Period 1',
      'Period 2',
      'Lunch',
      'Period 3',
      'Evening',
    ])
    // It does not change what the server sent.
    expect(PERIODS).toHaveLength(4)
  })
})

describe('the cells of a day', () => {
  it('makes one cell of a class that takes several periods', () => {
    expect(cellsOf([ownClass('Lab', ['p1', 'p2']), ownClass('Maths', ['p3'])])).toEqual([
      [2, '09:00-11:00', 'Lab'],
      [1, '11:30-12:30', 'Maths'],
    ])
  })

  it('keeps the same subject apart when it is two classes, and free periods too', () => {
    const [one, other] = [ownClass('Maths', ['p1']), ownClass('Maths', ['p2'], { room: '204' })]
    expect(cellsOf([one, other])).toEqual([
      [1, '09:00-10:00', 'Maths'],
      [1, '10:00-11:00', 'Maths'],
      [1, '11:30-12:30'],
    ])
    expect(cellsOf([])).toHaveLength(3)
  })

  it('shows every class of a period when they overlap in part', () => {
    expect(cellsOf([ownClass('Lab', ['p1', 'p2']), ownClass('Art', ['p2'])])).toEqual([
      [1, '09:00-10:00', 'Lab'],
      [1, '10:00-11:00', 'Lab', 'Art'],
      [1, '11:30-12:30'],
    ])
  })
})

describe('a page left open', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is read again only once another day has begun', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 16, 9) })
    const query = { state: { dataUpdatedAt: Date.now() } }
    vi.setSystemTime(new Date(2026, 11, 16, 23))
    expect(isFromAnotherDay(query)).toBe(false)
    vi.setSystemTime(new Date(2026, 11, 17, 7))
    expect(isFromAnotherDay(query)).toBe(true)
  })
})

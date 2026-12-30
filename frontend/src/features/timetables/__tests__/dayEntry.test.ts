import { describe, expect, it } from 'vitest'
import { dayEntry, isSameDay, nextPeriod, readDay, suggestedDay, type DayEntry } from '../day/dayEntry.ts'
import { schedule } from './fixtures.ts'

const day = dayEntry(schedule())
const withRow = (index: number, changes: Partial<DayEntry['periods'][number]>): DayEntry => ({
  ...day,
  periods: day.periods.map((row, at) => (at === index ? { ...row, ...changes } : row)),
})

describe('the college day as it is typed', () => {
  it('sends the periods by time, each with the ID it had', () => {
    const read = readDay({ ...day, working_days: [3, 1], periods: [...day.periods].reverse() })
    expect(read).toEqual({
      day: {
        time_zone: 'Asia/Kolkata',
        working_days: [1, 3],
        periods: schedule().periods,
      },
    })
  })

  it('offers a day that can be saved as it is', () => {
    const read = readDay(suggestedDay('Asia/Kolkata'))
    expect(read).toHaveProperty('day.working_days', [1, 2, 3, 4, 5, 6])
    expect(read).toHaveProperty('day.periods.2', {
      period_id: null,
      name: 'Short break',
      starts_at: '10:40',
      ends_at: '10:55',
      is_break: true,
    })
  })

  it.each([
    ['no working day', { ...day, working_days: [] }, 'Choose at least one working day.', 'working-day'],
    ['a period without a name', withRow(1, { name: ' ' }), 'Give every period a name.', 'name:p2'],
    ['a missing time', withRow(1, { ends_at: '' }), 'Enter when Period 2 starts and ends.', 'ends_at:p2'],
    ['an end before its start', withRow(1, { ends_at: '10:00' }), 'Period 2 must end after it starts.', 'ends_at:p2'],
    ['an overlap', withRow(1, { starts_at: '09:50' }), 'Period 2 starts before Period 1 ends.', 'starts_at:p2'],
    ['only breaks', { ...day, periods: [day.periods[2]] }, 'Add at least one period for classes.', undefined],
  ])('refuses %s', (_what, entry, problem, field) => {
    expect(readDay(entry)).toEqual(field ? { problem, field } : { problem })
  })

  it('adds a period after the last one, as long as the last class', () => {
    expect(nextPeriod(day.periods)).toMatchObject({
      period_id: null,
      name: 'Period 4',
      starts_at: '12:30',
      ends_at: '13:30',
      is_break: false,
    })
    expect(nextPeriod([])).toMatchObject({ name: 'Period 1', starts_at: '09:00', ends_at: '09:50' })
    expect(nextPeriod(withRow(3, { ends_at: '23:30' }).periods)).toMatchObject({ ends_at: '23:59' })
  })

  it('has changed when a name, a time or a day has, and not when only the order has', () => {
    expect(isSameDay(day, { ...day, periods: [...day.periods].reverse(), working_days: [3, 2, 1] })).toBe(true)
    expect(isSameDay(day, withRow(0, { name: 'First' }))).toBe(false)
    expect(isSameDay(day, { ...day, working_days: [1, 2] })).toBe(false)
    expect(isSameDay(day, { ...day, time_zone: 'UTC' })).toBe(false)
  })
})

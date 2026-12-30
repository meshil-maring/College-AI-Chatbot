import { expect, it } from 'vitest'
import { addDays, weekStart } from '../days.ts'

it('counts days across months, years and clock changes', () => {
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
  expect(addDays('2028-02-25', 7)).toBe('2028-03-03')
  expect(addDays('2026-03-28', 7)).toBe('2026-04-04')
  expect(addDays('2027-01-04', -7)).toBe('2026-12-28')
})

it('finds the Monday of a week, which ends on Sunday', () => {
  expect(weekStart('2026-12-28')).toBe('2026-12-28')
  expect(weekStart('2027-01-01')).toBe('2026-12-28')
  expect(weekStart('2027-01-03')).toBe('2026-12-28')
  expect(weekStart('2027-01-04')).toBe('2027-01-04')
})

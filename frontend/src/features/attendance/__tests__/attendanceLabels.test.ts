import { describe, expect, it } from 'vitest'
import { attendancePercent, attendedLabel, countMarks, heldLabel, markCounts } from '../attendanceLabels.ts'

const share = (attended_count: number, held_count: number) => ({ attended_count, held_count })

describe('attendance numbers', () => {
  it.each([
    [0, 5, 0],
    [1, 3, 33.3],
    [2, 3, 66.6],
    [3, 4, 75],
    // 74.96 must not read as having reached 75.
    [1874, 2500, 74.9],
    [5, 5, 100],
  ])('reads %i of %i classes as %s%%', (attended, held, percent) => {
    expect(attendancePercent(share(attended, held))).toBe(percent)
  })

  it('has no percentage before a class was held', () => {
    expect(attendancePercent(share(0, 0))).toBeNull()
  })

  it('says how many classes were attended', () => {
    expect(attendedLabel(share(1, 1))).toBe('1 of 1 class')
    expect(attendedLabel(share(0, 3))).toBe('0 of 3 classes')
  })

  it('numbers a class only on a day that had more than one', () => {
    const held = { held_on: '2026-12-12', class_number: 1, classes_that_day: 1 }
    expect(heldLabel(held)).not.toContain('class')
    expect(heldLabel({ ...held, class_number: 2, classes_that_day: 2 })).toMatch(/2026, class 2$/)
  })

  it('counts each mark and leaves out those nobody has', () => {
    const counts = countMarks(['present', 'on_duty', null, 'present', 'late'])
    expect(counts).toEqual({ present: 2, absent: 0, late: 1, on_duty: 1 })
    expect(markCounts(counts)).toBe('2 present · 1 late · 1 on duty')
    expect(markCounts(countMarks([]))).toBe('No marks')
  })
})

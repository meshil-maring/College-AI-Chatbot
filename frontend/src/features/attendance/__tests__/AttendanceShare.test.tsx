import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AttendanceShare from '../AttendanceShare.tsx'

const show = (attended_count: number, held_count: number, is_low: boolean) =>
  render(<AttendanceShare count={{ attended_count, held_count, is_low }} minimum={75} />).container

describe('a share of attendance', () => {
  it('writes the number and the classes behind it beside the bar', () => {
    const shown = show(18, 24, false)
    expect(shown).toHaveTextContent(/^75%18 of 24 classes$/)
    expect(shown.querySelector('[aria-hidden="true"] > span')).toHaveStyle({ width: '75%' })
  })

  it('says in words that it is low, as the server decided', () => {
    expect(show(17, 24, true)).toHaveTextContent('70.8%Below 75%17 of 24 classes')
    expect(show(17, 24, false)).not.toHaveTextContent('Below')
  })

  it('never shows a zero for a class that was not held', () => {
    const shown = show(0, 0, false)
    expect(shown).toHaveTextContent(/^No classes yet$/)
    expect(show(0, 2, true)).toHaveTextContent('0%Below 75%0 of 2 classes')
  })
})

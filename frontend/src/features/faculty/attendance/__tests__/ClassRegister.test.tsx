import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classAttendanceApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { ClassRegister } from '../../../../types/attendance.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import ClassRegisterPage from '../register/ClassRegisterPage.tsx'
import { heldClass, READS_ONLY, register, registerStudent, SOURCE } from './fixtures.ts'

vi.mock('../../../../services/academics/classAttendanceApi.ts')

const read = vi.mocked(api.getClassRegister)
const PATH = `/faculty/classes/${OFFERING}/attendance`

async function open(data: ClassRegister = register()) {
  read.mockResolvedValue(data)
  render(<ClassRegisterPage source={SOURCE} offeringId={OFFERING} />)
  await screen.findByRole('heading', { level: 1, name: 'Attendance: Programming' })
}
const rows = (region: string) =>
  within(screen.getByRole('region', { name: region }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent)
const students = () => rows('Attendance of each student')
const held = () => rows('Table of classes held')
const fact = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent
const days = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    heldClass({ session_id: `s-${index}`, held_on: `2026-11-${String(count - index).padStart(2, '0')}` }),
  )

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
})

describe('the attendance of a class', () => {
  it('shows the classes held and each student’s share, pointing out who is low', async () => {
    await open(
      register({
        sessions: [
          heldClass({ class_number: 2, classes_that_day: 2 }),
          heldClass({
            session_id: 'old',
            held_on: '2026-12-01',
            can_change: false,
            changed_by_name: 'Hari Head',
            changed_at: '2026-12-11T08:00:00Z',
          }),
        ],
      }),
    )
    expect([fact('Teacher'), fact('Classes held'), fact('Students below 75%')]).toEqual(['Tina Teacher', '2', '1'])
    const [latest, old] = held()
    expect(latest).toMatch(/12.*2026, class 22 present · 1 absentTina Teacher.*Correct$/)
    expect(latest).not.toContain('Corrected by')
    expect(old).toMatch(/Corrected by Hari Head, .*View$/)
    expect(screen.getByRole('link', { name: /^Correct the class of .*class 2$/ })).toHaveAttribute(
      'href',
      `${PATH}/${heldClass().session_id}`,
    )
    expect(students()).toEqual([
      'Asha RaoREG-ASHA100%4 of 4 classes',
      'Bina DasREG-BINA50%Below 75%2 of 4 classes',
      'Chitra SenNot registered yetREG-CHITRANo classes yet',
    ])
  })

  it('lists only the low students when asked, and finds one by name or number', async () => {
    await open()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Only below 75% (1)' }))
    expect(students()).toHaveLength(1)
    expect(screen.getByText('Showing 1 of 3 students')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search students' }), 'asha')
    expect(screen.getByText('No students match this search.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox'))
    expect(students()).toHaveLength(1)
    await userEvent.clear(screen.getByRole('searchbox'))
    await userEvent.type(screen.getByRole('searchbox'), 'reg-bina')
    expect(students()[0]).toContain('Bina Das')
  })

  it('shows the newest ten classes first, and all of them when asked', async () => {
    await open(register({ sessions: days(12) }))
    expect(held()).toHaveLength(10)
    expect(held()[0]).toMatch(/^.*12.*2026/)
    await userEvent.click(screen.getByRole('button', { name: 'Show all 12 classes' }))
    expect(held()).toHaveLength(12)
    await userEvent.click(screen.getByRole('button', { name: 'Show the newest 10' }))
    expect(held()).toHaveLength(10)
  })

  it('offers no filter, no extra button and no low number when there is nothing to show', async () => {
    await open(register({ sessions: days(10), students: [registerStudent('Asha Rao')] }))
    expect(fact('Students below 75%')).toBe('None')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Show/ })).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 1 student')).toBeInTheDocument()
  })

  it.each([
    ['the teacher', {}, /^You can mark a class held from .*5.*2026 to .*12.*2026, and correct it for 7 days/, true],
    [
      'the Head',
      { is_teacher: false, is_head: true, editable_from: '2026-08-01' },
      /^As Head of Department you can add/,
      true,
    ],
    ['the Class In-Charge', READS_ONLY, /^You can see this attendance\. Only the subject teacher/, false],
    [
      'the teacher after the term',
      { editable_from: null, editable_until: null },
      /^You have no day to mark now/,
      false,
    ],
  ])('tells %s what they can do', async (_who, changes, note, canMark) => {
    await open(register(changes))
    expect(screen.getByText(note)).toBeInTheDocument()
    const link = screen.queryByRole('link', { name: 'Mark attendance' })
    if (canMark) expect(link).toHaveAttribute('href', `${PATH}/new`)
    else expect(link).not.toBeInTheDocument()
  })

  it('covers a class nobody has marked and a section without students', async () => {
    await open(register({ students: [], teacher_names: [] }))
    expect(screen.getByText('No class has been marked yet.')).toBeInTheDocument()
    expect(screen.getByText('No students have been placed in this section yet.')).toBeInTheDocument()
    expect([fact('Teacher'), fact('Classes held')]).toEqual(['No teacher assigned', 'None yet'])
  })
})

describe('when the attendance cannot be shown', () => {
  const start = () => render(<ClassRegisterPage source={SOURCE} offeringId={OFFERING} />)

  it('shows the server’s message and reads it again when asked', async () => {
    const message = 'Attendance needs a database update that has not been applied yet.'
    read.mockRejectedValueOnce(new AdminApiError(503, message, undefined, 'ATTENDANCE_NOT_INSTALLED'))
    start()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('link', { name: 'Class' })).toHaveAttribute('href', `/faculty/classes/${OFFERING}`)
    read.mockResolvedValue(register())
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
  })

  it('shows nothing that belongs to another institution', async () => {
    read.mockResolvedValue(register({ institution_id: 'someone-else' }))
    start()
    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance is unavailable for this institution.')
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()
  })
})

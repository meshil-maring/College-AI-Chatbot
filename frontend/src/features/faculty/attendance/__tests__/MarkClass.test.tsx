import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classAttendanceApi.ts'
import type { ClassRegister } from '../../../../types/attendance.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import MarkClassPage from '../mark/MarkClassPage.tsx'
import { dropDraft } from '../mark/useMarkDraft.ts'
import { heldClass, READS_ONLY, register, registerStudent, saved, SOURCE } from './fixtures.ts'

vi.mock('../../../../services/academics/classAttendanceApi.ts')

const read = vi.mocked(api.getClassRegister)
const send = vi.mocked(api.markClass)

async function open(data: ClassRegister = register()) {
  read.mockResolvedValue(data)
  render(<MarkClassPage source={SOURCE} offeringId={OFFERING} />)
  await screen.findByText(/^Programming \(CS101\)/)
}
const marksOf = (name: string) => screen.getByRole('radiogroup', { name })
const choose = (name: string, mark: string) => userEvent.click(within(marksOf(name)).getByRole('radio', { name: mark }))
const day = () => screen.getByLabelText('Day of the class')
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save attendance' }))

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  dropDraft(SOURCE.scope, OFFERING)
  send.mockResolvedValue(saved())
})

describe('marking a class', () => {
  it('starts on the last day that can be marked, with everyone who takes the class and no mark chosen', async () => {
    await open()
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, expect.any(AbortSignal))
    expect(day()).toHaveValue('2026-12-12')
    expect(day()).toHaveAttribute('min', '2026-12-05')
    expect(day()).toHaveAttribute('max', '2026-12-12')
    expect(screen.getAllByRole('radiogroup')).toHaveLength(2)
    expect(
      within(marksOf('Asha Rao'))
        .getAllByRole('radio')
        .map((choice) => (choice as HTMLInputElement).labels?.[0].textContent),
    ).toEqual(['Present', 'Absent', 'Late', 'On duty'])
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument()
    expect(screen.getByText('0 of 2 marked')).toBeInTheDocument()
    // Someone in the room who is not on the sheet is explained.
    expect(
      screen.getByText('Chitra Sen is not listed: their Semester Registration is not finished.'),
    ).toBeInTheDocument()
  })

  it('marks everyone still without a mark as present and leaves the others alone', async () => {
    await open()
    await choose('Bina Das', 'Absent')
    await userEvent.click(screen.getByRole('button', { name: 'Mark the other 1 present' }))
    expect(within(marksOf('Asha Rao')).getByRole('radio', { name: 'Present' })).toBeChecked()
    expect(within(marksOf('Bina Das')).getByRole('radio', { name: 'Absent' })).toBeChecked()
    expect(screen.getByText('2 of 2 marked · 1 present · 1 absent')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /present$/ })).not.toBeInTheDocument()
  })

  it('moves to the first student without a mark instead of saving', async () => {
    await open(
      register({ students: ['Asha Rao', 'Bina Das', 'Dev Nair', 'Esha Das'].map((name) => registerStudent(name)) }),
    )
    await choose('Asha Rao', 'Late')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search students' }), 'asha')
    expect(screen.getAllByRole('radiogroup')).toHaveLength(1)
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('3 students still need a mark: Bina Das, Dev Nair and 1 more.')
    // The search would have hidden them.
    expect(screen.getAllByRole('radiogroup')).toHaveLength(4)
    expect(within(marksOf('Bina Das')).getAllByRole('radio')[0]).toHaveFocus()
    expect(marksOf('Bina Das')).toHaveAccessibleDescription(/Needs a mark/)
    expect(marksOf('Asha Rao')).not.toHaveAccessibleDescription(/Needs a mark/)
    expect(send).not.toHaveBeenCalled()
  })

  it('drops that message once a mark is entered, and still points out the others', async () => {
    await open(register({ students: ['Asha Rao', 'Bina Das', 'Dev Nair'].map((name) => registerStudent(name)) }))
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('3 students still need a mark')
    await choose('Asha Rao', 'Late')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(marksOf('Asha Rao')).not.toHaveAccessibleDescription(/Needs a mark/)
    expect(marksOf('Bina Das')).toHaveAccessibleDescription(/Needs a mark/)
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('2 students still need a mark')
    await userEvent.click(screen.getByRole('button', { name: 'Mark the other 2 present' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('leaves the mark open for a student who joined after that day, and asks for it from then on', async () => {
    await open(
      register({ students: [registerStudent('Asha Rao'), registerStudent('Dinesh Rao', { joined_on: '2026-12-09' })] }),
    )
    expect(within(marksOf('Dinesh Rao')).queryByRole('radio', { name: 'No mark' })).not.toBeInTheDocument()
    fireEvent.change(day(), { target: { value: '2026-12-08' } })
    expect(within(marksOf('Dinesh Rao')).getByRole('radio', { name: 'No mark' })).toBeChecked()
    expect(marksOf('Dinesh Rao')).toHaveAccessibleDescription(/Joined .*2026/)
    await choose('Dinesh Rao', 'Late')
    expect(screen.getByText('1 of 2 marked · 1 late')).toBeInTheDocument()
    await choose('Dinesh Rao', 'No mark')
    expect(screen.getByText('0 of 2 marked')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mark everyone present' }))
    await save()
    expect(send).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, {
      held_on: '2026-12-08',
      class_number: 1,
      marks: { 'student-asha': 'present' },
    })
  })

  it('asks before a second class on the same day, and saves it as the next one', async () => {
    await open(register({ sessions: [heldClass()] }))
    expect(screen.getByText('This day already has a class.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open class 1' })).toHaveAttribute(
      'href',
      `/faculty/classes/${OFFERING}/attendance/${heldClass().session_id}`,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Mark everyone present' }))
    await save()
    const another = screen.getByRole('checkbox', { name: /Save this one as class 2/ })
    expect(screen.getByRole('alert')).toHaveTextContent('This day already has a class.')
    expect(another).toHaveFocus()
    expect(send).not.toHaveBeenCalled()
    await userEvent.click(another)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await save()
    expect(send.mock.calls[0][2]).toMatchObject({ held_on: '2026-12-12', class_number: 2 })
  })

  it('asks again about a second class when the day changes', async () => {
    await open(register({ sessions: [heldClass(), heldClass({ session_id: 'other', held_on: '2026-12-10' })] }))
    await userEvent.click(screen.getByRole('checkbox'))
    fireEvent.change(day(), { target: { value: '2026-12-10' } })
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    fireEvent.change(day(), { target: { value: '2026-12-11' } })
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it.each([
    ['before the first day', '2026-12-04'],
    ['after today', '2026-12-13'],
    ['left empty', ''],
  ])('refuses a day %s', async (_why, value) => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Mark everyone present' }))
    fireEvent.change(day(), { target: { value } })
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent(/^Choose a day from .*5.*2026 to .*12.*2026/)
    expect(day()).toHaveFocus()
    expect(send).not.toHaveBeenCalled()
  })

  it.each([
    ['a Class In-Charge', READS_ONLY, 'Only the subject teacher or a Head of Department can change it.'],
    ['a teacher outside the term', { editable_from: null, editable_until: null }, 'You have no day to mark now.'],
    [
      'a class nobody takes yet',
      { students: [registerStudent('Chitra Sen', { is_registered: false, joined_on: null })] },
      'Nobody has registered for this subject yet.',
    ],
  ])('explains to %s why there is nothing to mark', async (_who, changes, text) => {
    await open(register(changes))
    expect(screen.getByText(new RegExp(text.replace(/\./g, '\\.')))).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save attendance' })).not.toBeInTheDocument()
  })
})

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classAttendanceApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { AttendanceSaved, MarkedClassDetails } from '../../../../types/attendance.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import MarkedClassPage from '../marked/MarkedClassPage.tsx'
import { markedClass, markedStudent, READS_ONLY, saved, SESSION, SOURCE } from './fixtures.ts'

vi.mock('../../../../services/academics/classAttendanceApi.ts')

const read = vi.mocked(api.getMarkedClass)
const correct = vi.mocked(api.correctClass)
const remove = vi.mocked(api.removeClass)

async function open(data: MarkedClassDetails = markedClass()) {
  read.mockResolvedValue(data)
  render(<MarkedClassPage source={SOURCE} offeringId={OFFERING} sessionId={SESSION} />)
  await screen.findByRole('heading', { level: 1, name: /^Attendance on/ })
}
const marksOf = (name: string) => screen.getByRole('radiogroup', { name })
const markOf = (name: string) => within(marksOf(name)).getByRole('radio', { checked: true })
const choose = (name: string, mark: string) => userEvent.click(within(marksOf(name)).getByRole('radio', { name: mark }))
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save corrections' }))

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  correct.mockResolvedValue(saved({ version: 2, changed_count: 1 }))
  remove.mockResolvedValue(saved({ version: 2 }))
  window.history.replaceState(null, '', `/faculty/classes/${OFFERING}/attendance/${SESSION}`)
})

describe('correcting a class', () => {
  it('sends only the marks that differ, then shows what the server holds', async () => {
    await open()
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, SESSION, expect.any(AbortSignal))
    expect(screen.getByText('2 present · 1 absent')).toBeInTheDocument()
    expect(screen.getByText(/^You can correct this class until .*19.*2026\. After that/)).toBeInTheDocument()
    expect(screen.getByText('No changes yet')).toBeInTheDocument()
    await choose('Bina Das', 'Late')
    expect(marksOf('Bina Das')).toHaveAccessibleDescription(/Was Absent/)
    expect(screen.getByText('1 change to save')).toBeInTheDocument()
    read.mockResolvedValue(
      markedClass({ version: 2, students: [markedStudent('Asha Rao', 'present'), markedStudent('Bina Das', 'late')] }),
    )
    await save()
    expect(correct).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, SESSION, {
      version: 1,
      marks: { 'student-bina': 'late' },
    })
    expect(await screen.findByText('Attendance corrected')).toBeInTheDocument()
    expect(await screen.findByText('No changes yet')).toBeInTheDocument()
    expect(markOf('Bina Das')).toBe(within(marksOf('Bina Das')).getByRole('radio', { name: 'Late' }))
    expect(window.location.pathname).toBe(`/faculty/classes/${OFFERING}/attendance/${SESSION}`)
    // A change already saved does not come back when someone else corrects the mark later.
    read.mockResolvedValue(
      markedClass({
        version: 3,
        students: [markedStudent('Asha Rao', 'present'), markedStudent('Bina Das', 'on_duty')],
      }),
    )
    await queryClient.invalidateQueries()
    await waitFor(() => expect(within(marksOf('Bina Das')).getByRole('radio', { name: 'On duty' })).toBeChecked())
    expect(screen.getByText('No changes yet')).toBeInTheDocument()
  })

  it('does not count a mark set back to what it was, or save nothing', async () => {
    await open()
    await choose('Asha Rao', 'Absent')
    await choose('Asha Rao', 'Present')
    expect(screen.getByText('No changes yet')).toBeInTheDocument()
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('Change a mark first.')
    expect(correct).not.toHaveBeenCalled()
  })

  it('keeps the change when someone else corrected the class first, and saves it on the newer one', async () => {
    const message = 'Someone else changed this class. Check the marks and save again.'
    correct.mockRejectedValueOnce(new AdminApiError(409, message, undefined, 'ATTENDANCE_CHANGED'))
    await open()
    await choose('Bina Das', 'Late')
    read.mockResolvedValue(
      markedClass({
        version: 5,
        students: [markedStudent('Asha Rao', 'on_duty'), markedStudent('Bina Das', 'absent')],
      }),
    )
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    await waitFor(() => expect(within(marksOf('Asha Rao')).getByRole('radio', { name: 'On duty' })).toBeChecked())
    expect(within(marksOf('Bina Das')).getByRole('radio', { name: 'Late' })).toBeChecked()
    await save()
    expect(correct).toHaveBeenLastCalledWith('jwt', OFFERING, SESSION, {
      version: 5,
      marks: { 'student-bina': 'late' },
    })
  })

  it('takes a mark back only from someone who joined after the class', async () => {
    await open(
      markedClass({
        held_on: '2026-12-08',
        students: [
          markedStudent('Asha Rao', 'present'),
          markedStudent('Dinesh Rao', 'absent', { joined_on: '2026-12-09' }),
          markedStudent('Esha Das', null),
          markedStudent('Farhan Ali', 'present', { in_class: false, joined_on: null }),
        ],
      }),
    )
    const canBeEmpty = (name: string) => within(marksOf(name)).queryByRole('radio', { name: 'No mark' }) !== null
    expect(['Asha Rao', 'Dinesh Rao', 'Esha Das', 'Farhan Ali'].map(canBeEmpty)).toEqual([false, true, true, false])
    expect(marksOf('Dinesh Rao')).toHaveAccessibleDescription(/Joined .*9.*2026/)
    expect(marksOf('Farhan Ali')).toHaveAccessibleDescription(/No longer in this class/)
    await choose('Dinesh Rao', 'No mark')
    await choose('Esha Das', 'On duty')
    expect(marksOf('Esha Das')).toHaveAccessibleDescription(/Was without a mark/)
    await save()
    expect(correct.mock.calls[0][3].marks).toEqual({ 'student-dinesh': null, 'student-esha': 'on_duty' })
  })
})

describe('removing a class', () => {
  const askToRemove = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Remove this class' }))
    return screen.getByRole('dialog', { name: 'Remove this class?', hidden: true })
  }

  it('asks first, then removes the version on screen and goes back to the attendance', async () => {
    await open(markedClass({ version: 3, class_number: 2, classes_that_day: 2 }))
    let dialog = await askToRemove()
    expect(dialog).toHaveTextContent(/The class of .*12.*2026, class 2 stops counting for every student in it/)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep it', hidden: true }))
    expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
    expect(remove).not.toHaveBeenCalled()
    let answer!: (value: AttendanceSaved) => void
    remove.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const pages = window.history.length
    dialog = await askToRemove()
    await userEvent.dblClick(within(dialog).getByRole('button', { name: 'Remove class', hidden: true }))
    expect(within(dialog).getByRole('button', { name: 'Removing…', hidden: true })).toBeDisabled()
    await act(async () => answer(saved({ version: 4 })))
    expect(remove).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, SESSION, 3)
    expect(await screen.findByText('Class removed')).toBeInTheDocument()
    await waitFor(() => expect(window.location.pathname).toBe(`/faculty/classes/${OFFERING}/attendance`))
    expect(window.history.length).toBe(pages)
  })

  it('keeps the question open with the reason when it is refused', async () => {
    const message = 'Only a Head of Department can change this class now.'
    remove.mockRejectedValue(new AdminApiError(403, message, undefined, 'ATTENDANCE_LOCKED'))
    await open()
    const dialog = await askToRemove()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove class', hidden: true }))
    expect(await within(dialog).findByRole('alert', { hidden: true })).toHaveTextContent(message)
    expect(window.location.pathname).toBe(`/faculty/classes/${OFFERING}/attendance/${SESSION}`)
    // Asked again later, it does not start with the old refusal.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep it', hidden: true }))
    expect(within(await askToRemove()).queryByRole('alert', { hidden: true })).not.toBeInTheDocument()
  })
})

describe('reading a class', () => {
  it('shows the marks without any way to change them', async () => {
    await open(
      markedClass({
        ...READS_ONLY,
        can_change: false,
        students: [
          markedStudent('Asha Rao', 'on_duty'),
          markedStudent('Bina Das', 'absent', { in_class: false }),
          markedStudent('Esha Das', null),
        ],
      }),
    )
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual([
      'Asha RaoREG-ASHAOn duty',
      'Bina DasNo longer in this classREG-BINAAbsent',
    ])
    expect(
      screen.getByText('Only the subject teacher or a Head of Department can change this class.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('lists each correction with the mark before, the mark after, and who made it', async () => {
    const change = {
      student_id: 'student-asha',
      name: 'Asha Rao',
      register_number: 'REG-ASHA',
      changed_at: '2026-12-12T11:00:00Z',
    }
    await open(
      markedClass({
        changed_by_name: 'Hari Head',
        changed_at: '2026-12-12T11:00:00Z',
        changes: [
          {
            ...change,
            change_id: 'c2',
            changed_by_name: 'Hari Head',
            changed_as: 'head',
            mark_before: 'late',
            mark_after: null,
          },
          {
            ...change,
            change_id: 'c1',
            changed_by_name: 'Tina Teacher',
            changed_as: 'teacher',
            mark_before: 'absent',
            mark_after: 'late',
          },
        ],
      }),
    )
    const items = within(screen.getByRole('region', { name: 'Corrections' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent(/Asha RaoHari Head \(Head of Department\), .*2026.*Latechanged toNo mark/)
    expect(items[1]).toHaveTextContent(/Asha RaoTina Teacher \(subject teacher\), .*2026.*Absentchanged toLate/)
  })

  it('never shows a class of another institution', async () => {
    read.mockResolvedValue(markedClass({ institution_id: 'someone-else' }))
    render(<MarkedClassPage source={SOURCE} offeringId={OFFERING} sessionId={SESSION} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance is unavailable for this institution.')
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()
  })

  it('says so when the class is gone, with a way back', async () => {
    read.mockRejectedValue(new AdminApiError(404, 'This attendance was not found.', undefined, 'ATTENDANCE_NOT_FOUND'))
    render(<MarkedClassPage source={SOURCE} offeringId={OFFERING} sessionId={SESSION} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('This attendance was not found.')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Attendance' })).toHaveAttribute(
      'href',
      `/faculty/classes/${OFFERING}/attendance`,
    )
  })
})

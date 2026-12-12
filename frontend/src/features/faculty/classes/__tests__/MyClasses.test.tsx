import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/myClassesApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { MyClasses } from '../../../../types/faculty/myClasses.ts'
import MyClassesPage from '../MyClassesPage.tsx'
import { myClasses, OFFERING, section, SECTION, subjectClass, taught, TENANT } from './fixtures.ts'

vi.mock('../../../../services/academics/myClassesApi.ts')

const SOURCE = { scope: 'scope-1', institutionId: TENANT, token: 'jwt' }
const read = vi.mocked(api.getMyClasses)

async function open(data: MyClasses) {
  read.mockResolvedValue(data)
  render(<MyClassesPage source={SOURCE} />)
  await vi.waitFor(() => expect(screen.queryByText('Loading your classes…')).not.toBeInTheDocument())
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/faculty/classes')
})

describe('My Classes', () => {
  it('lists a taught class with its section, term and counts, and opens it', async () => {
    await open(myClasses({ teaching: [taught()] }))
    const table = within(screen.getByRole('region', { name: 'Classes you teach' })).getByRole('table')
    const row = within(table).getAllByRole('row')[1]
    for (const text of ['Programming', 'CSE 2026 · Section A', 'B.Tech CSE · Semester 1', 'Odd Term 2026-27'])
      expect(within(row).getByText(text)).toBeInTheDocument()
    expect(within(row).getByText('38 registered')).toBeInTheDocument()
    expect(within(row).getByText('2 not registered yet')).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'Attendance of Programming, CSE 2026 · Section A' })).toHaveAttribute(
      'href',
      `/faculty/classes/${OFFERING}/attendance`,
    )
    const link = within(row).getByRole('link', { name: 'View students of Programming, CSE 2026 · Section A' })
    await userEvent.click(link)
    expect(window.location.pathname).toBe(`/faculty/classes/${OFFERING}`)
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', expect.any(AbortSignal))
  })

  it('shows why an assigned class does not open yet', async () => {
    await open(
      myClasses({
        teaching: [
          taught({ academic_offering_id: 'o-1', status: 'pending', can_open: false }),
          taught({ academic_offering_id: 'o-2', status: 'upcoming', starts_on: '2027-02-01', can_open: false }),
        ],
      }),
    )
    expect(screen.getByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.getByText(/^You start .*2027/)).toBeInTheDocument()
    expect(screen.getAllByText('Not open to you yet')).toHaveLength(2)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('separates a Class In-Charge section from the sections of a headed department', async () => {
    await open(
      myClasses({
        sections: [
          section({ is_in_charge: true }),
          section({ academic_section_id: 's-b', section_name: 'Section B', is_head: true, class_in_charge_name: null }),
        ],
        department_classes: [subjectClass({ subject_name: 'Calculus', teacher_names: [] })],
      }),
    )
    const mine = screen.getByRole('region', { name: 'You are the Class In-Charge' })
    expect(within(mine).getAllByRole('link')).toHaveLength(1)
    expect(within(mine).getByRole('link')).toHaveAttribute('href', `/faculty/classes/sections/${SECTION}`)
    const department = screen.getByRole('region', { name: 'Sections in your department' })
    expect(within(department).getByText('CSE 2026 · Section B')).toBeInTheDocument()
    expect(within(department).getByText('Not appointed')).toBeInTheDocument()
    const subjects = screen.getByRole('region', { name: 'Your department’s subjects in other departments' })
    expect(within(subjects).getByText('Calculus')).toBeInTheDocument()
    expect(within(subjects).getByText('No teacher assigned')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Classes you teach' })).not.toBeInTheDocument()
  })

  it('keeps earlier terms out of the way until asked for, then lists them last', async () => {
    await open(
      myClasses({
        teaching: [
          taught({ academic_offering_id: 'old', subject_name: 'Old subject', period: 'earlier' }),
          taught({ subject_name: 'Current subject' }),
        ],
      }),
    )
    expect(screen.queryByText('Old subject')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show earlier terms (1)' }))
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(within(rows[0]).getByText('Current subject')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Old subject')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Earlier term')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Hide earlier terms' }))
    expect(screen.queryByText('Old subject')).not.toBeInTheDocument()
  })

  it('says so when every class is from an earlier term', async () => {
    await open(myClasses({ teaching: [taught({ period: 'earlier' })] }))
    expect(screen.getByText('You have no classes in the current term or an upcoming one.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('explains an empty list', async () => {
    await open(myClasses())
    expect(screen.getByRole('heading', { name: 'No classes yet' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows the server message and retries', async () => {
    const message = 'My Classes needs a database update that has not been applied yet. Contact your administrator.'
    read.mockRejectedValueOnce(new AdminApiError(503, message))
    render(<MyClassesPage source={SOURCE} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    read.mockResolvedValue(myClasses({ teaching: [taught()] }))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Programming')).toBeInTheDocument()
  })

  it('rejects classes returned for another institution', async () => {
    read.mockResolvedValue(myClasses({ institution_id: 'someone-else', teaching: [taught()] }))
    render(<MyClassesPage source={SOURCE} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('unavailable for this institution')
    expect(screen.queryByText('Programming')).not.toBeInTheDocument()
  })
})

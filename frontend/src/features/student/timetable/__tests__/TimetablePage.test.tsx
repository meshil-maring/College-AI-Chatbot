import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import { getMyTimetable } from '../../../../services/academics/myTimetableApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import { noTimetable, ownClass, ownTimetable } from '../../../timetables/own/__tests__/fixtures.ts'
import { StudentAccessContext } from '../../shared/useStudentResource.ts'
import TimetablePage from '../TimetablePage.tsx'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1' as string | null,
  role: 'student',
  sessionGeneration: 1,
  user: { user_id: 'user-1', institution_id: null as string | null, effective_permissions: [] as string[] },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/myTimetableApi.ts')

const read = vi.mocked(getMyTimetable)
const table = () => screen.findByRole('table')
/** Each day of the table: its name, then its cells. */
const rows = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((row) => [
      within(row).getByRole('rowheader').textContent,
      ...within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ])
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const weekTitle = () => screen.getByRole('heading', { level: 2 }).textContent

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  Object.assign(auth, { accessToken: 'jwt-1', role: 'student', sessionGeneration: 1 })
  auth.user = { user_id: 'user-1', institution_id: 'tenant-1', effective_permissions: ['registration.own.read'] }
})

describe('a student’s own week', () => {
  it('shows each working day with its classes, a double period as one, and holidays', async () => {
    read.mockResolvedValue(
      ownTimetable(
        {
          1: [ownClass('Lab', ['p1', 'p2'], { room: 'Lab 1' }), ownClass('Maths', ['p3'])],
          3: [ownClass('Art', ['p2'])],
        },
        { holidays: { 2: 'Founders’ Day' } },
      ),
    )
    render(<TimetablePage />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading your timetable…')
    const days = await rows()
    expect(days.map(([day]) => day)).toEqual([
      expect.stringMatching(/^Monday.*14/),
      expect.stringMatching(/^Tuesday.*15/),
      expect.stringMatching(/^Wednesday.*16.*Today$/),
      expect.stringMatching(/^Thursday/),
      expect.stringMatching(/^Friday/),
    ])
    expect(days[0].slice(1)).toEqual(['Lab (LAB)Lab TeacherRoomLab 1', 'Maths (MAT)Maths Teacher'])
    expect(screen.getByRole('cell', { name: /^Lab/ })).toHaveAttribute('colspan', '2')
    expect(days[1].slice(1)).toEqual(['Holiday: Founders’ Day'])
    expect(days[2].slice(1)).toEqual(['–No class', 'Art (ART)Art Teacher', '–No class'])
    expect(days[3].slice(1)).toEqual(['No classes'])
    expect(screen.getByText(/^Breaks: Lunch, 11:00/)).toBeInTheDocument()
    expect(screen.getByRole('row', { current: 'date' })).toHaveTextContent('Wednesday')
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt-1', null, expect.any(AbortSignal))
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('goes to other weeks and back, and never shows one week’s classes under another', async () => {
    const other = Promise.withResolvers<ReturnType<typeof ownTimetable>>()
    read.mockResolvedValueOnce(ownTimetable({ 1: [ownClass('Maths', ['p1'])] })).mockReturnValueOnce(other.promise)
    render(<TimetablePage />)
    await table()
    expect(screen.getByRole('button', { name: 'This week' })).toHaveAttribute('aria-pressed', 'true')
    await press('Next week')
    expect(weekTitle()).toMatch(/21.*2026 to .*27.*2026/)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'This week' })).toHaveAttribute('aria-pressed', 'false')
    // Another step does not wait for the week in between.
    read.mockResolvedValue(ownTimetable({ 5: [ownClass('Physics', ['p1'])] }, { day: '2026-12-28' }))
    await press('Next week')
    expect(await screen.findByText('Physics (PHY)')).toBeInTheDocument()
    expect(weekTitle()).toMatch(/28.*2026 to .*3.*2027/)
    expect(read.mock.calls.map(([, day]) => day)).toEqual([null, '2026-12-21', '2026-12-28'])
    await press('This week')
    expect(await screen.findByText('Maths (MAT)')).toBeInTheDocument()
  })

  it('leads to the first week of a timetable that starts later', async () => {
    read.mockResolvedValueOnce(noTimetable({ next_starts_on: '2027-01-06' }))
    render(<TimetablePage />)
    expect(await screen.findByText(/^The next timetable starts on .*6.*2027\.$/)).toBeInTheDocument()
    read.mockResolvedValue(ownTimetable({ 3: [ownClass('Maths', ['p1'])] }, { day: '2027-01-06' }))
    await press('Show that week')
    expect(await screen.findByText('Maths (MAT)')).toBeInTheDocument()
    expect(weekTitle()).toMatch(/4.*2027 to .*10.*2027/)
  })
})

describe('when the timetable is not available', () => {
  it('shows the server’s message, keeps the way to other weeks, and reads again when asked', async () => {
    read.mockResolvedValueOnce(ownTimetable({ 1: [ownClass('Maths', ['p1'])] }))
    render(<TimetablePage />)
    await table()
    read.mockRejectedValueOnce(new AdminApiError(503, 'Timetables need a database update.', undefined, 'X'))
    await press('Previous week')
    expect(await screen.findByRole('alert')).toHaveTextContent('Timetables need a database update.')
    read.mockResolvedValue(ownTimetable({ 1: [ownClass('Physics', ['p1'])] }, { day: '2026-12-07' }))
    await press('Try again')
    expect(await screen.findByText('Physics (PHY)')).toBeInTheDocument()
  })

  it('shows nothing that belongs to another institution', async () => {
    read.mockResolvedValue(ownTimetable({ 1: [ownClass('Maths', ['p1'])] }, { institution_id: 'someone-else' }))
    render(<TimetablePage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('unavailable for this institution.')
    expect(screen.queryByText(/Maths/)).not.toBeInTheDocument()
  })

  it('lets the shell close when the server refuses the account', async () => {
    const report = vi.fn()
    read.mockRejectedValue(new AdminApiError(403, 'private backend details', undefined, 'STUDENT_INACTIVE'))
    render(
      <StudentAccessContext value={report}>
        <TimetablePage />
      </StudentAccessContext>,
    )
    await waitFor(() => expect(report).toHaveBeenCalledExactlyOnceWith('STUDENT_INACTIVE'))
  })

  it.each([
    ['signed out', () => (auth.accessToken = null)],
    ['not a student', () => (auth.role = 'faculty')],
    ['without an institution', () => (auth.user.institution_id = null)],
    ['without the grant', () => (auth.user.effective_permissions = ['attendance.own.read'])],
  ])('reads nothing for someone %s', (_who, change) => {
    change()
    render(<TimetablePage />)
    expect(screen.getByRole('status')).toHaveTextContent('Your timetable is unavailable for this account.')
    expect(read).not.toHaveBeenCalled()
  })

  it('never shows one student another’s classes, and keeps the token out of the cache', async () => {
    read.mockResolvedValue(ownTimetable({ 1: [ownClass('Maths', ['p1'])] }))
    const { rerender } = render(<TimetablePage />)
    await table()
    Object.assign(auth, { accessToken: 'jwt-2', sessionGeneration: 2 })
    auth.user = { ...auth.user, user_id: 'user-2' }
    read.mockResolvedValue(ownTimetable({ 1: [ownClass('Physics', ['p1'])] }))
    rerender(<TimetablePage />)
    expect(screen.queryByText(/Maths/)).not.toBeInTheDocument()
    expect(await screen.findByText('Physics (PHY)')).toBeInTheDocument()
    const keys = queryClient.getQueryCache().getAll()
    expect(JSON.stringify(keys.map((query) => query.queryKey))).not.toContain('jwt')
  })
})

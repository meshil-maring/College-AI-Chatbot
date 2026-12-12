import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/myAttendanceApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { StudentSubject } from '../../../../types/attendance.ts'
import { StudentAccessContext } from '../../shared/useStudentResource.ts'
import AttendancePage from '../AttendancePage.tsx'
import { EARLIER, LOW, myAttendance, NOT_HELD, ownMarks, subject, TENANT, UPCOMING } from './attendanceFixtures.ts'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1' as string | null,
  role: 'student',
  sessionGeneration: 1,
  user: { user_id: 'user-1', institution_id: null as string | null, effective_permissions: [] as string[] },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/myAttendanceApi.ts')

const read = vi.mocked(api.getMyAttendance)
const readSubject = vi.mocked(api.getMySubjectAttendance)

async function open(...subjects: StudentSubject[]) {
  read.mockResolvedValue(myAttendance(subjects))
  const view = render(<AttendancePage />)
  await waitFor(() => expect(screen.queryByText('Loading your attendance…')).not.toBeInTheDocument())
  return view
}
const item = (name: string | RegExp) => screen.getByRole('heading', { level: 3, name }).closest('li') as HTMLElement
const terms = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  Object.assign(auth, { accessToken: 'jwt-1', role: 'student', sessionGeneration: 1 })
  auth.user = { user_id: 'user-1', institution_id: TENANT, effective_permissions: ['registration.own.read'] }
})

describe('a student’s own attendance', () => {
  it('shows each subject of the running term and warns plainly about a low one', async () => {
    await open(subject('Maths', LOW), subject('Physics'), subject('Robotics', NOT_HELD))
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt-1', expect.any(AbortSignal))
    expect(screen.getByText('Your attendance is below 75% in 1 subject.').parentElement).toHaveTextContent(/Maths$/)
    expect(item('Maths (MAT)')).toHaveTextContent('50%Below 75%3 of 6 classes')
    expect(item('Physics (PHY)')).toHaveTextContent('100%4 of 4 classes')
    expect(item('Robotics (ROB)')).toHaveTextContent('No classes yet')
    expect(within(item('Robotics (ROB)')).queryByRole('button')).not.toBeInTheDocument()
    expect(
      screen.getByText(/tell the teacher within 7 days of that class; after that, only a Head/),
    ).toBeInTheDocument()
    expect(readSubject).not.toHaveBeenCalled()
  })

  it('opens the classes of one subject with the student’s own marks, newest first', async () => {
    await open(subject('Maths', LOW), subject('Physics'))
    expect(screen.getByText(/below 75%/)).toBeInTheDocument()
    readSubject.mockResolvedValue(ownMarks('Maths'))
    await userEvent.click(within(item(/^Maths/)).getByRole('button', { name: 'View classes' }))
    const marks = await screen.findByRole('list', { name: 'Maths (MAT)' })
    const rows = within(marks)
      .getAllByRole('listitem')
      .map((row) => row.textContent)
    expect(rows).toEqual([
      expect.stringMatching(/12.*2026, class 2Late$/),
      expect.stringMatching(/12.*2026, class 1Absent$/),
      expect.stringMatching(/10.*2026On duty$/),
    ])
    expect(readSubject).toHaveBeenCalledExactlyOnceWith('jwt-1', 'offering-Maths', expect.any(AbortSignal))
    const button = within(item(/^Maths/)).getByRole('button', { name: 'Hide classes' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(button)
    expect(screen.queryByRole('list', { name: 'Maths (MAT)' })).not.toBeInTheDocument()
  })

  it('keeps the subjects when the classes of one cannot be read, and tries again', async () => {
    await open(subject('Maths'))
    readSubject.mockRejectedValueOnce(new AdminApiError(500, 'Attendance could not be read.'))
    await userEvent.click(screen.getByRole('button', { name: 'View classes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance could not be read.')
    expect(item(/^Maths/)).toHaveTextContent('100%')
    readSubject.mockResolvedValue(ownMarks('Maths'))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('On duty')).toBeInTheDocument()
  })

  it('names the section a student left, without a warning about it', async () => {
    const before = { academic_offering_id: 'before', is_enrolled: false, held_count: 4, attended_count: 1 }
    await open(subject('Maths', { section_name: 'Section B' }), subject('Maths', before))
    const [now, left] = screen.getAllByRole('listitem')
    expect(now).not.toHaveTextContent('a section you have left')
    expect(left).toHaveTextContent('From CSE 2026 · Section A, a section you have left')
    expect(left).toHaveTextContent('25%1 of 4 classes')
    expect(screen.queryByText(/below 75%/i)).not.toBeInTheDocument()
  })

  it('keeps other terms out of the way until asked for', async () => {
    await open(subject('Later', UPCOMING), subject('Maths'), subject('Old', { ...EARLIER, ...LOW }))
    expect(terms()).toEqual(['Semester 3 · Odd Term 2026-27'])
    // A finished term is no reason for a warning now.
    expect(screen.queryByText(/below 75%/i)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show other terms (2)' }))
    expect(terms()).toEqual([
      'Semester 3 · Odd Term 2026-27',
      'Semester 2 · Even Term 2025-26',
      'Semester 4 · Even Term 2026-27',
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Hide other terms' }))
    expect(terms()).toHaveLength(1)
  })

  it('explains an empty page', async () => {
    await open()
    expect(screen.getByText(/You have no subjects yet\. They appear here when you finish/)).toBeInTheDocument()
  })
})

describe('when attendance is not available', () => {
  it('shows the server’s message and reads it again when asked', async () => {
    const message = 'Attendance needs a database update that has not been applied yet.'
    read.mockRejectedValueOnce(new AdminApiError(503, message, undefined, 'ATTENDANCE_NOT_INSTALLED'))
    render(<AttendancePage />)
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    read.mockResolvedValue(myAttendance([subject('Maths')]))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Maths (MAT)' })).toBeInTheDocument()
  })

  it('shows nothing that belongs to another institution', async () => {
    read.mockResolvedValue(myAttendance([subject('Maths')], { institution_id: 'someone-else' }))
    render(<AttendancePage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance is unavailable for this institution.')
    expect(screen.queryByText(/Maths/)).not.toBeInTheDocument()
  })

  it.each(['STUDENT_NOT_APPROVED', 'STUDENT_INACTIVE', 'ACCOUNT_INACTIVE'])(
    'lets the shell close on %s',
    async (code) => {
      const report = vi.fn()
      read.mockRejectedValue(new AdminApiError(403, 'private backend details', undefined, code))
      render(
        <StudentAccessContext value={report}>
          <AttendancePage />
        </StudentAccessContext>,
      )
      await waitFor(() => expect(report).toHaveBeenCalledExactlyOnceWith(code))
    },
  )

  it.each([
    ['signed out', () => (auth.accessToken = null)],
    ['not a student', () => (auth.role = 'faculty')],
    ['without an institution', () => (auth.user.institution_id = null)],
    ['without the grant', () => (auth.user.effective_permissions = ['notices.read'])],
  ])('reads nothing for someone %s', (_who, change) => {
    change()
    render(<AttendancePage />)
    expect(screen.getByRole('status')).toHaveTextContent('Attendance is unavailable for this account.')
    expect(read).not.toHaveBeenCalled()
  })

  it('never shows one student another’s attendance, and keeps the token out of the cache', async () => {
    const { rerender } = await open(subject('Maths', LOW))
    Object.assign(auth, { accessToken: 'jwt-2', sessionGeneration: 2 })
    auth.user = { ...auth.user, user_id: 'user-2' }
    read.mockResolvedValue(myAttendance([subject('Physics')]))
    rerender(<AttendancePage />)
    expect(screen.queryByText(/Maths/)).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Physics (PHY)' })).toBeInTheDocument()
    expect(read).toHaveBeenLastCalledWith('jwt-2', expect.any(AbortSignal))
    const keys = queryClient
      .getQueryCache()
      .getAll()
      .map((query) => query.queryKey)
    expect(JSON.stringify(keys)).not.toContain('jwt')
  })
})

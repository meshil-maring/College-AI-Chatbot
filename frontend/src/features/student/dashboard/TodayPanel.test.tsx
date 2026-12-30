import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import { getMyTimetable } from '../../../services/academics/myTimetableApi.ts'
import { ownClass, ownTimetable } from '../../timetables/own/__tests__/fixtures.ts'
import { buildStudentNavigation } from '../workspace/studentNavigation.ts'
import StudentDashboard from './StudentDashboard.tsx'

const GRANTS = vi.hoisted(() => ['registration.own.read'])
vi.mock('../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({
    user: { user_id: 'u1', institution_id: 'tenant-1', effective_permissions: GRANTS },
    role: 'student',
    accessToken: 'jwt',
    sessionGeneration: 1,
  }),
}))
vi.mock('../../../services/academics/myTimetableApi.ts')
vi.mock('../../../services/academics/myMarksApi.ts', () => ({ getMyMarks: () => new Promise(() => {}) }))
vi.mock('../../../services/academics/myAttendanceApi.ts', () => ({ getMyAttendance: () => new Promise(() => {}) }))
vi.mock('../../../services/academics/semesterRegistration.ts', () => ({ getMySemesters: () => new Promise(() => {}) }))

const read = vi.mocked(getMyTimetable)
const panel = () => within(screen.getByRole('region', { name: 'Today’s Classes' }))
function open(onNavigate = vi.fn()) {
  render(<StudentDashboard navigation={buildStudentNavigation('student', GRANTS)} onNavigate={onNavigate} />)
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
})

describe('today’s classes on the dashboard', () => {
  it('lists them in order and leads to the whole week', async () => {
    const maths = ownClass('Maths', ['p1'], { room: '204' })
    read.mockResolvedValue(ownTimetable({ 3: [maths, ownClass('Physics', ['p3'])], 4: [ownClass('Art', ['p1'])] }))
    const onNavigate = vi.fn()
    open(onNavigate)
    expect(panel().getByRole('status')).toHaveTextContent('Loading today’s classes…')
    expect((await panel().findAllByRole('listitem')).map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^9:00.*Maths \(MAT\)Maths TeacherRoom204$/),
      expect.stringMatching(/^11:30.*Physics \(PHY\)Physics Teacher$/),
    ])
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', null, expect.any(AbortSignal))
    await userEvent.click(panel().getByRole('button', { name: 'View week' }))
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith('timetable')
  })

  it('keeps the rest of the dashboard when it cannot be read, and tries again', async () => {
    read.mockRejectedValueOnce(new Error('offline'))
    open()
    expect(await panel().findByRole('alert')).toHaveTextContent('Unable to load your timetable.')
    expect(screen.getByRole('region', { name: 'Upcoming Deadlines' })).toBeInTheDocument()
    read.mockResolvedValue(ownTimetable())
    await userEvent.click(panel().getByRole('button', { name: 'Try again' }))
    expect(await panel().findByText('You have no classes today.')).toBeInTheDocument()
  })
})

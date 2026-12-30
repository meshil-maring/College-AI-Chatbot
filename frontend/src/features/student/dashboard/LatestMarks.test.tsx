import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import { getMyMarks } from '../../../services/academics/myMarksApi.ts'
import { EARLIER, TENANT } from '../attendance/__tests__/attendanceFixtures.ts'
import { markedSubject, myMarks, ownMark } from '../marks/__tests__/marksFixtures.ts'
import { buildStudentNavigation } from '../workspace/studentNavigation.ts'
import StudentDashboard from './StudentDashboard.tsx'

const auth = vi.hoisted(() => ({ permissions: [] as string[] }))
vi.mock('../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({
    user: { user_id: 'u1', institution_id: 'tenant-1', effective_permissions: auth.permissions },
    role: 'student',
    accessToken: 'jwt',
    sessionGeneration: 1,
  }),
}))
vi.mock('../../../services/academics/myMarksApi.ts')
vi.mock('../../../services/academics/myAttendanceApi.ts', () => ({ getMyAttendance: () => new Promise(() => {}) }))
vi.mock('../../../services/academics/semesterRegistration.ts', () => ({ getMySemesters: () => new Promise(() => {}) }))
vi.mock('../../../services/academics/myTimetableApi.ts', () => ({ getMyTimetable: () => new Promise(() => {}) }))

const read = vi.mocked(getMyMarks)
const panel = () => within(screen.getByRole('region', { name: 'Latest Marks' }))
const shown = async () => (await panel().findAllByRole('listitem')).map((item) => item.textContent)
function open(onNavigate = vi.fn()) {
  render(<StudentDashboard navigation={buildStudentNavigation('student', auth.permissions)} onNavigate={onNavigate} />)
}
const on = (day: number) => ({ published_at: `2026-12-${day}T09:30:00Z` })

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  auth.permissions = ['registration.own.read']
})

describe('marks on the dashboard', () => {
  it('shows the four published last in the running term, and leads to the full page', async () => {
    read.mockResolvedValue(
      myMarks([
        markedSubject('Maths', [
          ownMark('Test 2', { ...on(14), mark: 6, is_below_pass: true }),
          ownMark('Test 1', on(10)),
          ownMark('Homework', on(11)),
        ]),
        markedSubject('Physics', [ownMark('Lab 1', { ...on(15), mark: 'absent' }), ownMark('Quiz', on(12))]),
        markedSubject('Old', [ownMark('Last term', on(20))], EARLIER),
      ]),
    )
    const onNavigate = vi.fn()
    open(onNavigate)
    expect(panel().getByRole('status')).toHaveTextContent('Loading your marks…')
    expect(await shown()).toEqual([
      expect.stringMatching(/^Lab 1Physics · Published .*15.*2026Absent0 of 20$/),
      expect.stringMatching(/^Test 2Maths · Published .*14.*20266 of 20Below pass mark$/),
      expect.stringMatching(/^QuizPhysics/),
      expect.stringMatching(/^HomeworkMaths/),
    ])
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', expect.any(AbortSignal))
    await userEvent.click(panel().getByRole('button', { name: 'View all' }))
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith('marks')
  })

  it('says so before anything is published, and when there are no subjects', async () => {
    read.mockResolvedValue(myMarks([markedSubject('Maths')]))
    open()
    expect(await panel().findByText('No marks published yet.')).toBeInTheDocument()
  })

  it('keeps the rest of the dashboard when marks cannot be read, and tries again', async () => {
    read.mockRejectedValueOnce(new Error('offline'))
    open()
    expect(await panel().findByRole('alert')).toHaveTextContent('Unable to load your marks.')
    expect(screen.getByRole('region', { name: 'Upcoming Deadlines' })).toBeInTheDocument()
    read.mockResolvedValue(myMarks([markedSubject('Maths', [ownMark('Test 1')])], { institution_id: TENANT }))
    await userEvent.click(panel().getByRole('button', { name: 'Try again' }))
    expect(await shown()).toHaveLength(1)
  })

  it('asks for nothing without the grant', () => {
    auth.permissions = ['profile.own.read']
    open()
    expect(panel().getByText('Marks are unavailable for this account.')).toBeInTheDocument()
    expect(panel().queryByRole('button')).not.toBeInTheDocument()
    expect(read).not.toHaveBeenCalled()
  })
})

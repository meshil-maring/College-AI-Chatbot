import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import { getMyTeachingTimetable } from '../../../../services/academics/myTimetableApi.ts'
import { ownClass, ownTimetable } from '../../../timetables/own/__tests__/fixtures.ts'
import MyTimetable from '../MyTimetable.tsx'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt',
  role: 'faculty',
  sessionGeneration: 1,
  user: { user_id: 'teacher-1', institution_id: 'tenant-1' as string | null, effective_permissions: [] },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/myTimetableApi.ts')

const read = vi.mocked(getMyTeachingTimetable)

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  auth.user.institution_id = 'tenant-1'
  window.history.replaceState(null, '', '/faculty/my-timetable')
})

describe('a teacher’s own week', () => {
  it('names the section of each class and offers attendance for today only', async () => {
    const both = (section: string) =>
      ownClass('Maths', ['p1'], { academic_offering_id: `maths-${section}`, section_name: `Section ${section}` })
    read.mockResolvedValue(ownTimetable({ 2: [ownClass('Lab', ['p1', 'p2'])], 3: [both('A'), both('B')] }))
    render(<MyTimetable />)
    expect(screen.getByRole('heading', { level: 1, name: 'My Timetable' })).toBeInTheDocument()
    const today = await screen.findByRole('row', { current: 'date' })
    // One combined class of two sections stands in one period.
    expect(within(today).getAllByRole('cell')[0]).toHaveTextContent(
      'Maths (MAT)CSE 2026 · Section AMark attendanceMaths (MAT)CSE 2026 · Section BMark attendance',
    )
    expect(screen.getAllByRole('link')).toHaveLength(2)
    await userEvent.click(screen.getByRole('link', { name: /Section B, 9:00/ }))
    expect(window.location.pathname).toBe('/faculty/classes/maths-B/attendance/new')
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', null, expect.any(AbortSignal))
  })

  it('explains a week without a timetable', async () => {
    read.mockResolvedValue(ownTimetable({}, { has_timetable: false }))
    render(<MyTimetable />)
    expect(await screen.findByText(/publishes the timetable of a section you teach\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show that week' })).not.toBeInTheDocument()
  })

  it('reads nothing for an account without an institution', () => {
    auth.user.institution_id = null
    render(<MyTimetable />)
    expect(screen.getByRole('status')).toHaveTextContent('Your timetable is unavailable for this account.')
    expect(read).not.toHaveBeenCalled()
  })
})

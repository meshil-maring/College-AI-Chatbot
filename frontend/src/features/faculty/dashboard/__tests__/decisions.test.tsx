import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import { getTeachingAssignments } from '../../../../services/academics/teachingApi.ts'
import { getMyClasses } from '../../../../services/academics/myClassesApi.ts'
import { getMyTeachingTimetable } from '../../../../services/academics/myTimetableApi.ts'
import { getMemberNotices, getOwnProfile } from '../../../../services/members/memberApi.ts'
import { getTransferReviews } from '../../../../services/students/transferApi.ts'
import type { TeachingAssignments } from '../../../../types/teaching.ts'
import type { TransferReviews, TransferStatus } from '../../../../types/transfer.ts'
import { ownTimetable } from '../../../timetables/own/__tests__/fixtures.ts'
import { noticeList, ownProfile } from '../../__tests__/memberFixtures.ts'
import { myClasses, TENANT } from '../../classes/__tests__/fixtures.ts'
import { buildFacultyNavigation } from '../../workspace/facultyNavigation.ts'
import FacultyDashboard from '../FacultyDashboard.tsx'

vi.mock('../../../auth/session/AuthProvider.tsx', async () => {
  const { TENANT: institution_id } = await import('../../classes/__tests__/fixtures.ts')
  const auth = {
    accessToken: 'jwt-1',
    role: 'faculty',
    sessionGeneration: 1,
    user: { user_id: 'user-1', institution_id },
  }
  return { useAuth: () => auth }
})
vi.mock('../../../../services/academics/myClassesApi.ts')
vi.mock('../../../../services/academics/myTimetableApi.ts')
vi.mock('../../../../services/academics/teachingApi.ts')
vi.mock('../../../../services/members/memberApi.ts')
vi.mock('../../../../services/students/transferApi.ts')

const onNavigate = vi.fn()
const open = (isHead: boolean) =>
  render(
    <FacultyDashboard
      navigation={buildFacultyNavigation('faculty', ['profile.own.read', 'students.read'], isHead)}
      onNavigate={onNavigate}
    />,
  )
const transfers = (...statuses: TransferStatus[]) =>
  ({
    institution_id: TENANT,
    can_review: true,
    can_decide: true,
    requests: statuses.map((status) => ({ status })),
  }) as TransferReviews
const teaching = (...decide: boolean[]) =>
  ({ institution_id: TENANT, assignments: decide.map((can_decide) => ({ can_decide })) }) as TeachingAssignments
const total = () => screen.getByRole('region', { name: 'To decide' })
const panel = () => screen.getByRole('region', { name: 'Waiting for your decision' })

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  vi.mocked(getOwnProfile).mockResolvedValue(ownProfile())
  vi.mocked(getMyClasses).mockResolvedValue(myClasses())
  vi.mocked(getMyTeachingTimetable).mockResolvedValue(ownTimetable({}, { institution_id: TENANT }))
  vi.mocked(getMemberNotices).mockResolvedValue(noticeList())
  vi.mocked(getTransferReviews).mockResolvedValue(transfers('submitted', 'under_review', 'approved'))
  vi.mocked(getTeachingAssignments).mockResolvedValue(teaching(true, false, false))
})

describe('decisions waiting for a Head of Department', () => {
  it('counts only what this Head may decide now, and opens the page for each', async () => {
    open(true)
    await waitFor(() => expect(total()).toHaveTextContent('3 requests2 transfers · 1 teaching request'))
    const rows = within(panel()).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('2 waiting')
    expect(rows[1]).toHaveTextContent('1 waiting')
    await userEvent.click(screen.getByRole('button', { name: 'Review transfers' }))
    await userEvent.click(screen.getByRole('button', { name: 'Review teaching' }))
    expect(onNavigate.mock.calls).toEqual([['transfers'], ['teaching']])
    expect(getTransferReviews).toHaveBeenCalledWith('jwt-1', 'open', expect.any(AbortSignal))
  })

  it('names only the kinds that wait', async () => {
    vi.mocked(getTeachingAssignments).mockResolvedValue(teaching(false))
    open(true)
    await waitFor(() => expect(total()).toHaveTextContent(/2 requests2 transfers$/))
  })

  it('says when nothing is waiting', async () => {
    vi.mocked(getTransferReviews).mockResolvedValue({ ...transfers('submitted'), can_decide: false })
    vi.mocked(getTeachingAssignments).mockResolvedValue(teaching(false))
    open(true)
    await waitFor(() => expect(total()).toHaveTextContent('0 requestsNothing is waiting'))
    expect(within(panel()).getAllByText('None waiting')).toHaveLength(2)
  })

  it('does not add up a total while one of the two reads is missing', async () => {
    vi.mocked(getTeachingAssignments).mockRejectedValueOnce(new Error('offline'))
    open(true)
    await waitFor(() => expect(total()).toHaveTextContent('Unable to load'))
    expect(await within(panel()).findByText('2 waiting')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(total()).toHaveTextContent('3 requests'))
  })

  it('asks for none of this for other faculty', async () => {
    open(false)
    expect(await screen.findByText('Assistant Professor')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'To decide' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Waiting for your decision' })).not.toBeInTheDocument()
    expect(getTransferReviews).not.toHaveBeenCalled()
    expect(getTeachingAssignments).not.toHaveBeenCalled()
  })
})

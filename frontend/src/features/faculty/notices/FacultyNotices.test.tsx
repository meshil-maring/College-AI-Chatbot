import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import { getMemberNotices } from '../../../services/members/memberApi.ts'
import { notice, noticeList } from '../__tests__/memberFixtures.ts'
import FacultyNotices from './FacultyNotices.tsx'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1' as string | null,
  role: 'faculty',
  user: { user_id: 'user-1', institution_id: 'college' },
}))
vi.mock('../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../services/members/memberApi.ts')

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  auth.accessToken = 'jwt-1'
  auth.user = { user_id: 'user-1', institution_id: 'college' }
})

it('shows every published notice in the order the server sent', async () => {
  vi.mocked(getMemberNotices).mockResolvedValue(
    noticeList(notice('Holiday', { is_pinned: true, category: 'event' }), notice('Exam dates'), notice('Library')),
  )
  render(<FacultyNotices />)
  expect(screen.getByRole('heading', { level: 1, name: 'Notices' })).toBeInTheDocument()
  expect((await screen.findAllByRole('listitem')).map((item) => item.querySelector('p')?.textContent)).toEqual([
    'Holiday',
    'Exam dates',
    'Library',
  ])
  expect(screen.getAllByText('Pinned')).toHaveLength(1)
  expect(getMemberNotices).toHaveBeenCalledExactlyOnceWith('jwt-1', 20, expect.any(AbortSignal))
})

it('says when there are none, and reports a failure with a retry', async () => {
  vi.mocked(getMemberNotices)
    .mockRejectedValueOnce(new Error('You do not have permission to perform this action'))
    .mockResolvedValue(noticeList())
  render(<FacultyNotices />)
  expect(await screen.findByRole('alert')).toHaveTextContent('You do not have permission to perform this action')
  expect(screen.queryByText('No recent notices.')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('No recent notices.')).toBeInTheDocument()
})

it('does not show the next person what the previous one read', async () => {
  vi.mocked(getMemberNotices).mockResolvedValueOnce(noticeList(notice('For the first college')))
  const first = render(<FacultyNotices />)
  expect(await screen.findByText('For the first college')).toBeInTheDocument()
  first.unmount()
  auth.user = { user_id: 'user-2', institution_id: 'other-college' }
  vi.mocked(getMemberNotices).mockReturnValue(new Promise(() => {}))
  render(<FacultyNotices />)
  expect(screen.getByText('Loading notices…')).toBeInTheDocument()
  expect(screen.queryByText('For the first college')).not.toBeInTheDocument()
})

it('reads nothing without a session', () => {
  auth.accessToken = null
  render(<FacultyNotices />)
  expect(screen.getByRole('status')).toHaveTextContent('Notices are unavailable for this account.')
  expect(getMemberNotices).not.toHaveBeenCalled()
})

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import { getMyMarks } from '../../../../services/academics/myMarksApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { MarkedSubject } from '../../../../types/student/myMarks.ts'
import { EARLIER, TENANT, UPCOMING } from '../../attendance/__tests__/attendanceFixtures.ts'
import { StudentAccessContext } from '../../shared/useStudentResource.ts'
import MarksPage from '../MarksPage.tsx'
import { markedSubject, myMarks, ownMark } from './marksFixtures.ts'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1' as string | null,
  role: 'student',
  sessionGeneration: 1,
  user: { user_id: 'user-1', institution_id: null as string | null, effective_permissions: [] as string[] },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/myMarksApi.ts')

const read = vi.mocked(getMyMarks)

async function open(...subjects: MarkedSubject[]) {
  read.mockResolvedValue(myMarks(subjects))
  const view = render(<MarksPage />)
  await waitFor(() => expect(screen.queryByText('Loading your marks…')).not.toBeInTheDocument())
  return view
}
const marksOf = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)
const item = (name: string) => screen.getByRole('heading', { level: 3, name }).closest('li')
const terms = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  Object.assign(auth, { accessToken: 'jwt-1', role: 'student', sessionGeneration: 1 })
  auth.user = { user_id: 'user-1', institution_id: TENANT, effective_permissions: ['registration.own.read'] }
})

describe('a student’s own marks', () => {
  it('shows each published mark of a subject and what they add up to', async () => {
    await open(
      markedSubject('Maths', [
        ownMark('Test 2', { mark: 6, pass_mark: 8, is_below_pass: true }),
        ownMark('Homework', { kind: 'assignment', mark: 'absent', maximum: 10, pass_mark: 4, is_below_pass: true }),
        ownMark('Test 1'),
      ]),
      markedSubject('Physics'),
    )
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt-1', expect.any(AbortSignal))
    expect(marksOf('Maths (MAT)')).toEqual([
      expect.stringMatching(
        /^Test 2Class test · .*10.*2026 · Pass mark 8 · Published .*12.*20266 of 20Below pass mark$/,
      ),
      expect.stringMatching(/^HomeworkAssignment · .* · Pass mark 4 · Published .*2026Absent0 of 10$/),
      expect.stringMatching(/^Test 1Class test · [^·]*2026 · Published .*202617\.5 of 20$/),
    ])
    expect(item('Maths (MAT)')).toHaveTextContent('Total 23.5 of 50')
    expect(item('Physics (PHY)')).toHaveTextContent('No marks published yet')
    expect(item('Physics (PHY)')).not.toHaveTextContent('Total')
  })

  it('says what these marks are, and until when a teacher can correct one', async () => {
    await open(markedSubject('Maths'))
    const text = screen.getByText(/These are not final results\. An absence counts as 0\./)
    expect(text).toHaveTextContent('tell the teacher within 7 days after it was published; after that, only a Head')
  })

  it('never speaks of the rest of the class', async () => {
    await open(markedSubject('Maths', [ownMark('Test 1')]))
    expect(document.body).not.toHaveTextContent(/average|rank|highest|draft/i)
  })

  it('names the section a student left, and keeps those marks', async () => {
    const before = { academic_offering_id: 'before', is_enrolled: false }
    await open(markedSubject('Maths'), markedSubject('Maths', [ownMark('Test 1')], before))
    const left = screen.getByText('From CSE 2026 · Section A, a section you have left').closest('li')
    expect(left).toHaveTextContent('Total 17.5 of 20')
  })

  it('keeps other terms out of the way until asked for', async () => {
    const { held_count: _held, attended_count: _attended, ...upcoming } = UPCOMING
    await open(markedSubject('Later', [], upcoming), markedSubject('Maths'), markedSubject('Old', [], EARLIER))
    expect(terms()).toEqual(['Semester 3 · Odd Term 2026-27'])
    await userEvent.click(screen.getByRole('button', { name: 'Show other terms (2)' }))
    expect(terms()).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Hide other terms' }))
    expect(terms()).toHaveLength(1)
  })

  it('explains an empty page', async () => {
    await open()
    expect(screen.getByText(/You have no subjects yet\. They appear here when you finish/)).toBeInTheDocument()
  })
})

describe('when marks are not available', () => {
  it('shows the server’s message and reads them again when asked', async () => {
    const message = 'Marks need a database update that has not been applied yet.'
    read.mockRejectedValueOnce(new AdminApiError(503, message, undefined, 'MARKS_NOT_INSTALLED'))
    render(<MarksPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    read.mockResolvedValue(myMarks([markedSubject('Maths')]))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Maths (MAT)' })).toBeInTheDocument()
  })

  it('shows nothing that belongs to another institution', async () => {
    read.mockResolvedValue(myMarks([markedSubject('Maths')], { institution_id: 'someone-else' }))
    render(<MarksPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Marks are unavailable for this institution.')
    expect(screen.queryByText(/Maths/)).not.toBeInTheDocument()
  })

  it('lets the shell close when the server refuses the account', async () => {
    const report = vi.fn()
    read.mockRejectedValue(new AdminApiError(403, 'private backend details', undefined, 'STUDENT_INACTIVE'))
    render(
      <StudentAccessContext value={report}>
        <MarksPage />
      </StudentAccessContext>,
    )
    await waitFor(() => expect(report).toHaveBeenCalledExactlyOnceWith('STUDENT_INACTIVE'))
  })

  it.each([
    ['signed out', () => (auth.accessToken = null)],
    ['not a student', () => (auth.role = 'faculty')],
    ['without an institution', () => (auth.user.institution_id = null)],
    ['without the grant', () => (auth.user.effective_permissions = ['results.own.read'])],
  ])('reads nothing for someone %s', (_who, change) => {
    change()
    render(<MarksPage />)
    expect(screen.getByRole('status')).toHaveTextContent('Marks are unavailable for this account.')
    expect(read).not.toHaveBeenCalled()
  })

  it('never shows one student another’s marks, and keeps the token out of the cache', async () => {
    const { rerender } = await open(markedSubject('Maths', [ownMark('Test 1')]))
    Object.assign(auth, { accessToken: 'jwt-2', sessionGeneration: 2 })
    auth.user = { ...auth.user, user_id: 'user-2' }
    read.mockResolvedValue(myMarks([markedSubject('Physics')]))
    rerender(<MarksPage />)
    expect(screen.queryByText(/Maths/)).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Physics (PHY)' })).toBeInTheDocument()
    expect(read).toHaveBeenLastCalledWith('jwt-2', expect.any(AbortSignal))
    const keys = queryClient.getQueryCache().getAll()
    expect(JSON.stringify(keys.map((query) => query.queryKey))).not.toContain('jwt')
  })
})

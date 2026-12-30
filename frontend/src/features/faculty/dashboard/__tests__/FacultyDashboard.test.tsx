import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import { getMyClasses } from '../../../../services/academics/myClassesApi.ts'
import { getMyTeachingTimetable } from '../../../../services/academics/myTimetableApi.ts'
import { getMemberNotices, getOwnProfile } from '../../../../services/members/memberApi.ts'
import { ownClass, ownTimetable } from '../../../timetables/own/__tests__/fixtures.ts'
import { notice, noticeList, ownProfile } from '../../__tests__/memberFixtures.ts'
import { myClasses, OFFERING, SECTION, section, taught, TENANT } from '../../classes/__tests__/fixtures.ts'
import { buildFacultyNavigation } from '../../workspace/facultyNavigation.ts'
import FacultyDashboard from '../FacultyDashboard.tsx'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1',
  role: 'faculty',
  sessionGeneration: 1,
  user: { user_id: 'user-1', institution_id: null as string | null },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/myClassesApi.ts')
vi.mock('../../../../services/academics/myTimetableApi.ts')
vi.mock('../../../../services/members/memberApi.ts')

const GRANTS = ['profile.own.read', 'students.read', 'notices.read']
const onNavigate = vi.fn()
const open = (permissions = GRANTS) =>
  render(<FacultyDashboard navigation={buildFacultyNavigation('faculty', permissions)} onNavigate={onNavigate} />)
const card = (name: string) => screen.getByRole('region', { name })
/** Every part of the dashboard by name, in page order; the app's own notification area is not one. */
const partNames = () =>
  screen
    .getAllByRole('region')
    .filter((item) => !item.hasAttribute('aria-live'))
    .map((item) => item.getAttribute('aria-label') ?? within(item).getByRole('heading').textContent)
const classRows = async () =>
  (await within(card('Your classes')).findAllByRole('listitem')).map((item) => item.textContent)

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  auth.user.institution_id = TENANT
  window.history.replaceState(null, '', '/faculty/dashboard')
  vi.mocked(getOwnProfile).mockResolvedValue(ownProfile())
  vi.mocked(getMyClasses).mockResolvedValue(myClasses({ teaching: [taught()] }))
  vi.mocked(getMyTeachingTimetable).mockResolvedValue(ownTimetable({}, { institution_id: TENANT }))
  vi.mocked(getMemberNotices).mockResolvedValue(noticeList(notice('Holiday')))
})

describe('the faculty dashboard', () => {
  it('brings together the member, their classes and the newest notices', async () => {
    vi.mocked(getMemberNotices).mockResolvedValue(
      noticeList(...['One', 'Two', 'Three', 'Four'].map((name) => notice(name))),
    )
    open()
    expect(await screen.findByRole('heading', { level: 1, name: /^Good \w+, Tina Teacher/ })).toBeInTheDocument()
    expect(card('Designation')).toHaveTextContent('Assistant ProfessorComputer Science')
    await waitFor(() => expect(card('You teach')).toHaveTextContent('1 classThis term'))
    expect(card('Class In-Charge')).toHaveTextContent('Not assigned')
    expect(screen.getByText('Odd Term 2026-27')).toBeInTheDocument()
    expect(await classRows()).toEqual([
      'Programming (CS101)CSE 2026 · Section A · Semester 138 registered · 2 not registered yetMark attendance',
    ])
    expect(await within(card('Recent notices')).findAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByText('Four')).not.toBeInTheDocument()
    const cards = ['Designation', 'You teach', 'Class In-Charge']
    expect(partNames()).toEqual([...cards, 'Today’s classes', 'Your classes', 'Recent notices'])
  })

  it('opens the full pages and a class from its own address', async () => {
    open()
    await userEvent.click(within(card('Your classes')).getByRole('button', { name: 'View all' }))
    await userEvent.click(within(card('Recent notices')).getByRole('button', { name: 'View all' }))
    expect(onNavigate.mock.calls).toEqual([['classes'], ['notices']])
    await userEvent.click(await screen.findByRole('link', { name: /^Programming/ }))
    expect(window.location.pathname).toBe(`/faculty/classes/${OFFERING}`)
  })

  it('shows today’s classes, each with the way to its attendance, and leads to the whole week', async () => {
    const classes = { 3: [ownClass('Maths', ['p1'], { room: '204' })], 4: [ownClass('Physics', ['p1'])] }
    vi.mocked(getMyTeachingTimetable).mockResolvedValue(ownTimetable(classes, { institution_id: TENANT }))
    open()
    const today = within(card('Today’s classes'))
    expect((await today.findAllByRole('listitem')).map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^9:00.*Maths \(MAT\)CSE 2026 · Section ARoom204Mark attendance$/),
    ])
    expect(getMyTeachingTimetable).toHaveBeenCalledExactlyOnceWith('jwt-1', null, expect.any(AbortSignal))
    await userEvent.click(today.getByRole('button', { name: 'View week' }))
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith('my-timetable')
  })

  it('keeps the other parts when the timetable cannot be read, and tries again', async () => {
    vi.mocked(getMyTeachingTimetable).mockRejectedValueOnce(new Error('offline'))
    open()
    expect(await within(card('Today’s classes')).findByRole('alert')).toHaveTextContent('offline')
    expect(await classRows()).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('You have no classes today.')).toBeInTheDocument()
  })

  it('counts only running classes as taught and explains the rest', async () => {
    vi.mocked(getMyClasses).mockResolvedValue(
      myClasses({
        teaching: [
          taught(),
          taught({ academic_offering_id: 'pending', subject_name: 'Calculus', status: 'pending', can_open: false }),
          taught({ academic_offering_id: 'later', subject_name: 'Robotics', status: 'upcoming', can_open: false }),
          taught({ academic_offering_id: 'next-term', subject_name: 'Networks', period: 'upcoming' }),
          taught({ academic_offering_id: 'old', subject_name: 'Old subject', period: 'earlier' }),
        ],
      }),
    )
    open()
    await waitFor(() => expect(card('You teach')).toHaveTextContent('1 class1 waiting for approval · 2 starting later'))
    const rows = await classRows()
    expect(rows).toHaveLength(4)
    expect(rows[1]).toContain('Waiting for approval')
    // Only the class running now can be marked from here.
    const mark = screen.getAllByRole('link', { name: /^Mark attendance/ })
    expect(mark.map((link) => link.getAttribute('href'))).toEqual([`/faculty/classes/${OFFERING}/attendance/new`])
    expect(mark[0]).toHaveAccessibleName('Mark attendance: Programming (CS101), CSE 2026 · Section A · Semester 1')
    expect(screen.queryByRole('link', { name: /^Calculus/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Old subject/)).not.toBeInTheDocument()
  })

  it('opens the section of a Class In-Charge, and leaves a Head’s other sections to My Classes', async () => {
    vi.mocked(getMyClasses).mockResolvedValue(
      myClasses({
        sections: [section({ is_in_charge: true }), section({ academic_section_id: 'department', is_head: true })],
      }),
    )
    open()
    await waitFor(() =>
      expect(card('Class In-Charge')).toHaveTextContent('CSE 2026 · Section A38 registered · 2 not registered yet'),
    )
    expect(await classRows()).toHaveLength(1)
    await userEvent.click(screen.getByRole('link', { name: 'Your section, CSE 2026 · Section A · Semester 1' }))
    expect(window.location.pathname).toBe(`/faculty/classes/sections/${SECTION}`)
  })

  it('shows six classes and says how many more there are', async () => {
    vi.mocked(getMyClasses).mockResolvedValue(
      myClasses({ teaching: Array.from({ length: 8 }, (_, n) => taught({ academic_offering_id: `class-${n}` })) }),
    )
    open()
    expect(await classRows()).toHaveLength(6)
    expect(screen.getByText('2 more in My Classes.')).toBeInTheDocument()
    expect(card('You teach')).toHaveTextContent('8 classes')
  })

  it('names the term only when every running class shares it', async () => {
    vi.mocked(getMyClasses).mockResolvedValue(
      myClasses({ teaching: [taught(), taught({ academic_offering_id: 'other', term_name: 'Summer Term' })] }),
    )
    open()
    expect(await classRows()).toHaveLength(2)
    expect(screen.queryByText(/Term 2026-27/)).not.toBeInTheDocument()
  })

  it('keeps the other parts when one read fails, and never shows a count it did not read', async () => {
    const missing = 'My Classes needs a database update that has not been applied yet.'
    vi.mocked(getMyClasses).mockRejectedValueOnce(new Error(missing))
    open()
    expect(card('You teach')).toHaveTextContent('You teachLoading…')
    expect(await within(card('Your classes')).findByRole('alert')).toHaveTextContent(missing)
    expect(card('You teach')).toHaveTextContent('You teachUnable to load')
    expect(card('Class In-Charge')).toHaveTextContent('Unable to load')
    expect(await screen.findByText('Holiday')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(card('You teach')).toHaveTextContent('1 class'))
  })

  it('works for a member with no classes, details or notices yet', async () => {
    vi.mocked(getOwnProfile).mockResolvedValue(ownProfile({ name: '', common: null, faculty: null }))
    vi.mocked(getMyClasses).mockResolvedValue(myClasses())
    vi.mocked(getMemberNotices).mockResolvedValue(noticeList())
    open()
    expect(await screen.findByText(/You have no classes of your own this term/)).toBeInTheDocument()
    expect(await screen.findByText('No recent notices.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Good (morning|afternoon|evening) 👋$/)
    expect(card('Designation')).toHaveTextContent('Not added yet')
    expect(card('You teach')).toHaveTextContent('0 classes')
  })

  it('leaves out, and does not read, what the member may not see', async () => {
    open(['profile.own.read'])
    expect(await screen.findByText('Assistant Professor')).toBeInTheDocument()
    expect(partNames()).toEqual(['Designation'])
    expect(getMyClasses).not.toHaveBeenCalled()
    expect(getMyTeachingTimetable).not.toHaveBeenCalled()
    expect(getMemberNotices).not.toHaveBeenCalled()
  })

  it('reads nothing for an account without an institution', () => {
    auth.user.institution_id = null
    open()
    expect(screen.getByRole('status')).toHaveTextContent('Your dashboard is unavailable for this account.')
    expect(getOwnProfile).not.toHaveBeenCalled()
  })
})

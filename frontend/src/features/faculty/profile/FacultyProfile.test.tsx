import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import { getOwnProfile } from '../../../services/members/memberApi.ts'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { ownProfile } from '../__tests__/memberFixtures.ts'
import { section, TENANT } from '../classes/__tests__/fixtures.ts'
import FacultyProfile from './FacultyProfile.tsx'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1',
  role: 'faculty',
  user: { user_id: 'user-1', institution_id: null as string | null },
}))
vi.mock('../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../services/members/memberApi.ts')

const value = (label: string) => screen.getByText(label).nextElementSibling?.textContent
const part = (name: string) => screen.findByRole('region', { name })

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  auth.accessToken = 'jwt-1'
  auth.user = { user_id: 'user-1', institution_id: TENANT }
  vi.mocked(getOwnProfile).mockResolvedValue(ownProfile())
})

describe('the faculty profile', () => {
  it('keeps the profile through a token renewal, but never shows it to the next person', async () => {
    const first = render(<FacultyProfile />)
    expect(await screen.findByText('EMP-7')).toBeInTheDocument()
    first.unmount()
    auth.accessToken = 'jwt-renewed'
    const renewed = render(<FacultyProfile />)
    expect(screen.getByText('EMP-7')).toBeInTheDocument()
    expect(getOwnProfile).toHaveBeenCalledOnce()
    renewed.unmount()
    auth.user = { ...auth.user, user_id: 'user-2' }
    vi.mocked(getOwnProfile).mockReturnValue(new Promise(() => {}))
    render(<FacultyProfile />)
    expect(screen.getByText('Loading your profile…')).toBeInTheDocument()
    expect(screen.queryByText('EMP-7')).not.toBeInTheDocument()
  })

  it('shows every recorded detail, with nothing to edit and no internal IDs', async () => {
    vi.mocked(getOwnProfile).mockResolvedValue(
      ownProfile({ additional_departments: [{ department_id: 'private-2', code: 'MAT', name: 'Mathematics' }] }),
    )
    const { container } = render(<FacultyProfile />)
    await part('Your details')
    expect(
      Object.fromEntries(
        [...container.querySelectorAll('dt')].map((item) => [item.textContent, value(item.textContent!)]),
      ),
    ).toEqual({
      Name: 'Tina Teacher',
      Email: 'tina@college.test',
      Phone: '+91 98765 43210',
      'Employee ID': 'EMP-7',
      Designation: 'Assistant Professor',
      'Joining date': formatDay('2021-07-01'),
      Department: 'Computer Science',
      'Additional departments': 'Mathematics',
      Qualification: 'M.Tech',
      Specialization: 'Machine learning',
      Experience: '6.5 years',
      'Employment type': 'Permanent',
      'Employed since': formatDay('2021-07-01'),
    })
    expect(container.textContent).not.toMatch(/private-/)
    expect(container.querySelectorAll('input, select, textarea, button')).toHaveLength(0)
  })

  it('says when a contract ended', async () => {
    const { faculty } = ownProfile()
    vi.mocked(getOwnProfile).mockResolvedValue(
      ownProfile({
        employment_status: 'contract_ended',
        faculty: { ...faculty!, employment_type: 'visiting', contract_end_date: '2026-11-30', experience_years: 1 },
      }),
    )
    render(<FacultyProfile />)
    await part('Qualification and employment')
    expect([value('Contract ended'), value('Employment type'), value('Experience')]).toEqual([
      formatDay('2026-11-30'),
      'Visiting Faculty',
      '1 year',
    ])
  })

  it('still opens when the administrator has not added the details', async () => {
    vi.mocked(getOwnProfile).mockResolvedValue(
      ownProfile({ name: '', common: null, faculty: null, employment_status: 'not_set', primary_department: null }),
    )
    render(<FacultyProfile />)
    expect(await screen.findByText(/employee details have not been added yet/)).toBeInTheDocument()
    expect([value('Name'), value('Email'), value('Employee ID')]).toEqual(['—', 'tina@college.test', '—'])
    expect(screen.getByText(/employment details have not been added yet/)).toBeInTheDocument()
  })

  it('lists current responsibilities with what each is for', async () => {
    const term = { starts_on: '2026-07-01', planned_end_on: null, section: null }
    vi.mocked(getOwnProfile).mockResolvedValue(
      ownProfile({
        responsibilities: [
          { ...term, responsibility: 'head_of_department', target_code: 'CSE', target_name: 'Computer Science' },
          {
            ...term,
            responsibility: 'class_in_charge',
            target_code: 'A',
            target_name: 'Section A',
            section: section(),
          },
          {
            ...term,
            responsibility: 'subject_coordinator',
            target_code: 'CS101',
            target_name: 'Programming',
            planned_end_on: '2027-06-30',
          },
        ],
      }),
    )
    render(<FacultyProfile />)
    const items = within(await part('Responsibilities')).getAllByRole('listitem')
    const since = `Since ${formatDay('2026-07-01')}`
    expect(items.map((item) => [...item.querySelectorAll('p')].map((line) => line.textContent))).toEqual([
      ['Head of Department', 'Computer Science (CSE)', since],
      ['Class In-Charge', 'CSE 2026 · Section A · Semester 1 · Odd Term 2026-27', since],
      ['Subject Coordinator', 'Programming (CS101)', `${since}, until ${formatDay('2027-06-30')}`],
    ])
  })

  it.each([
    ['has none', [], /None at the moment/],
    ['cannot be read before the database update', null, /need a database update that has not been applied/],
  ])('explains a member who %s', async (_case, responsibilities, message) => {
    vi.mocked(getOwnProfile).mockResolvedValue(ownProfile({ responsibilities }))
    render(<FacultyProfile />)
    expect(within(await part('Responsibilities')).getByText(message)).toBeInTheDocument()
    expect(value('Employee ID')).toBe('EMP-7')
  })

  it('reports a failed read and tries again', async () => {
    vi.mocked(getOwnProfile).mockRejectedValueOnce(new Error('Your profile could not be loaded. Try again.'))
    render(<FacultyProfile />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Your profile could not be loaded.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await part('Your details')).toBeInTheDocument()
  })

  it('refuses a profile from another institution, and reads nothing without one', async () => {
    vi.mocked(getOwnProfile).mockResolvedValue(ownProfile({ institution_id: 'another' }))
    const { unmount } = render(<FacultyProfile />)
    expect(await screen.findByRole('alert')).toHaveTextContent('unavailable for this institution')
    expect(screen.queryByText('Tina Teacher')).not.toBeInTheDocument()
    unmount()
    auth.user.institution_id = null
    vi.mocked(getOwnProfile).mockClear()
    render(<FacultyProfile />)
    expect(screen.getByRole('status')).toHaveTextContent('Your profile is unavailable for this account.')
    expect(getOwnProfile).not.toHaveBeenCalled()
  })
})

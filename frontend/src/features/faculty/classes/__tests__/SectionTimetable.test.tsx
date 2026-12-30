import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import { getSectionTimetable } from '../../../../services/academics/classTimetablesApi.ts'
import { getClassSection } from '../../../../services/academics/myClassesApi.ts'
import { entry, inUse, sheet } from '../../../timetables/__tests__/fixtures.ts'
import { classSectionPath, sectionTimetablePath } from '../classRoutes.ts'
import FacultyClasses from '../FacultyClasses.tsx'
import { SECTION, sectionDetails, TENANT } from './fixtures.ts'

vi.mock('../../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({
    accessToken: 'jwt',
    sessionGeneration: 1,
    role: 'faculty',
    user: { user_id: 'charge-1', institution_id: TENANT, effective_permissions: [] },
  }),
}))
vi.mock('../../../../services/academics/myClassesApi.ts')
vi.mock('../../../../services/academics/classTimetablesApi.ts')

const read = vi.mocked(getSectionTimetable)
function open(path: string) {
  window.history.replaceState(null, '', path)
  render(<FacultyClasses />)
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  vi.mocked(getClassSection).mockResolvedValue(sectionDetails())
})

describe('the timetable of a section, for its Class In-Charge', () => {
  it('opens from the section, to read only, and leads back to it', async () => {
    read.mockResolvedValue(sheet([inUse({ entries: [entry(1, 'p1', 'prog', 'Lab 1')] })], { can_change: false }))
    open(classSectionPath(SECTION))
    await userEvent.click(await screen.findByRole('link', { name: 'View timetable' }))
    expect(window.location.pathname).toBe(sectionTimetablePath(SECTION))
    expect(await screen.findByRole('heading', { level: 1, name: /^Timetable of CSE 2026/ })).toHaveFocus()
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, expect.any(AbortSignal))
    const week = screen.getByRole('region', { name: 'Week, in use now' })
    expect(within(week).getByText('Programming')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Section' }))
    expect(window.location.pathname).toBe(classSectionPath(SECTION))
  })

  it.each([
    ['before the period times are set', { schedule_version: 0, periods: [], working_days: [] }],
    ['before a timetable is published', {}],
  ])('says nothing is published %s, without asking the reader to make one', async (_when, changes) => {
    read.mockResolvedValue(sheet([], { can_change: false, ...changes }))
    open(sectionTimetablePath(SECTION))
    expect(await screen.findByText('No timetable is published for this section yet.')).toBeInTheDocument()
    expect(screen.queryByText(/make timetables/)).not.toBeInTheDocument()
  })

  it('is not offered for a term that has ended', async () => {
    vi.mocked(getClassSection).mockResolvedValue(sectionDetails({ period: 'earlier' }))
    open(classSectionPath(SECTION))
    await screen.findByRole('heading', { level: 1, name: 'CSE 2026 · Section A' })
    expect(screen.queryByRole('link', { name: 'View timetable' })).not.toBeInTheDocument()
  })
})

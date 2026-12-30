import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classTimetablesApi.ts'
import { listed, schedule, SECTION, sections, sheet, TENANT } from '../../../timetables/__tests__/fixtures.ts'
import HeadTimetables from '../HeadTimetables.tsx'
import { resolveTimetableRoute } from '../timetableRoutes.ts'

vi.mock('../../../../services/academics/classTimetablesApi.ts')
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({
    accessToken: 'jwt',
    sessionGeneration: 1,
    role: 'faculty',
    user: { user_id: 'head-1', institution_id: TENANT, effective_permissions: [] },
  }),
}))

const title = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })

beforeEach(() => {
  queryClient.clear()
  vi.mocked(api.getTimetableSections).mockResolvedValue(sections([listed()], { is_admin: false }))
  vi.mocked(api.getSectionTimetable).mockResolvedValue(sheet())
  vi.mocked(api.getCollegeSchedule).mockResolvedValue(schedule({ can_change: false }))
})

it.each([
  ['/faculty/timetables', { page: 'sections' }],
  ['/faculty/timetables/', { page: 'sections' }],
  ['/faculty/timetables/periods', { page: 'college-day' }],
  [`/faculty/timetables/${SECTION.toUpperCase()}`, { page: 'section', id: SECTION }],
  ['/faculty/timetables/other', null],
  [`/faculty/timetables/${SECTION}/draft`, null],
])('reads the address %s', (path, route) => {
  expect(resolveTimetableRoute(path)).toEqual(route)
})

it('takes a Head from their sections to one of them, and to the period times', async () => {
  window.history.replaceState({}, '', '/faculty/timetables')
  render(<HeadTimetables />)
  await title('Timetables')
  await screen.findByRole('heading', { name: 'Sections in your department' })
  await userEvent.click(screen.getByRole('link', { name: /^Make timetable/ }))
  await title(/^Timetable of CSE 2026/)
  expect(window.location.pathname).toBe(`/faculty/timetables/${SECTION}`)
  expect(screen.getByRole('button', { name: 'Save draft' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Timetables' }))
  await userEvent.click(screen.getByRole('link', { name: 'Period times and holidays' }))
  await title('Period times and holidays')
  expect(window.location.pathname).toBe('/faculty/timetables/periods')
  expect(await screen.findByText('Only an administrator changes these times.')).toBeInTheDocument()
})

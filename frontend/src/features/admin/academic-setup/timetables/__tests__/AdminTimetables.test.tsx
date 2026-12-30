import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../../lib/queryClient.ts'
import * as api from '../../../../../services/academics/classTimetablesApi.ts'
import { AdminApiError } from '../../../../../services/admin/http.ts'
import { listed, schedule, SECTION, sections, sheet, TENANT } from '../../../../timetables/__tests__/fixtures.ts'
import { useAdminWorkspaceNavigation } from '../../../navigation/useAdminWorkspaceNavigation.ts'
import AcademicSidebar from '../../overview/AcademicSidebar.tsx'
import AcademicWorkspace from '../../overview/AcademicWorkspace.tsx'

vi.mock('../../../../../services/academics/classTimetablesApi.ts')
vi.mock('../../../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({
    accessToken: 'jwt',
    sessionGeneration: 1,
    role: 'admin',
    user: { user_id: 'admin-1', institution_id: TENANT, effective_permissions: ['courses.manage'] },
  }),
}))

const LIST = '?view=academic-setup&academic=timetables'
/** The parts of the admin workspace that decide which academic page is open. */
function Workspace() {
  const { academicPage, navigateAcademic } = useAdminWorkspaceNavigation()
  return (
    <>
      <AcademicSidebar page={academicPage} onNavigate={navigateAcademic} />
      <AcademicWorkspace page={academicPage} search="" onNavigate={navigateAcademic} onClearSearch={vi.fn()} />
    </>
  )
}
const open = (search: string) => {
  window.history.replaceState({}, '', `/${search}`)
  render(<Workspace />)
}
const title = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const menu = () => within(screen.getByRole('navigation', { name: 'Academic Setup navigation' }))

beforeEach(() => {
  queryClient.clear()
  vi.mocked(api.getTimetableSections).mockResolvedValue(sections([listed()]))
  vi.mocked(api.getSectionTimetable).mockResolvedValue(sheet())
  vi.mocked(api.getCollegeSchedule).mockResolvedValue(schedule())
})

it('opens a section from the list, and goes back with the browser, the link and the menu', async () => {
  open(LIST)
  await title('Timetables')
  expect(menu().getByRole('button', { name: 'Timetables' })).toHaveAttribute('aria-current', 'page')
  expect(screen.queryByRole('region', { name: 'Academic setup guide' })).not.toBeInTheDocument()
  await userEvent.click(await screen.findByRole('link', { name: /^Make timetable/ }))
  expect(await title(/^Timetable of CSE 2026/)).toHaveFocus()
  expect(window.location.search).toBe(`${LIST}&timetable=${SECTION}`)
  expect(menu().getByRole('button', { name: 'Timetables' })).toHaveAttribute('aria-current', 'page')
  await userEvent.click(screen.getByRole('link', { name: 'Timetables' }))
  await title('Timetables')
  act(() => {
    window.history.replaceState({}, '', `/${LIST}&timetable=${SECTION}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await title(/^Timetable of CSE 2026/)
  await userEvent.click(menu().getByRole('button', { name: 'Timetables' }))
  await title('Timetables')
  expect(window.location.search).toBe(LIST)
})

it('opens the period times from the menu, and leaves the section behind', async () => {
  open(`${LIST}&timetable=${SECTION}`)
  await title(/^Timetable of CSE 2026/)
  await userEvent.click(menu().getByRole('button', { name: 'Period times and holidays' }))
  await title('Period times and holidays')
  expect(window.location.search).toBe('?view=academic-setup&academic=college-day')
  expect(await screen.findByRole('button', { name: 'Save period times' })).toBeInTheDocument()
})

it('shows the list for an address that names no section, and why a section does not open', async () => {
  open(`${LIST}&timetable=everything`)
  await title('Timetables')
  expect(api.getSectionTimetable).not.toHaveBeenCalled()
  vi.mocked(api.getSectionTimetable).mockRejectedValue(
    new AdminApiError(404, 'This was not found, or you do not have access to it.'),
  )
  act(() => {
    window.history.replaceState({}, '', `/${LIST}&timetable=${SECTION}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('This was not found, or you do not have access to it.')
  expect(screen.getByRole('link', { name: 'Timetables' })).toHaveAttribute('href', `/${LIST}`)
})

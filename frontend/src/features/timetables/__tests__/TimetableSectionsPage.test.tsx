import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import * as api from '../../../services/academics/classTimetablesApi.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import type { TimetableSections } from '../../../types/timetable/classTimetables.ts'
import TimetableSectionsPage from '../sections/TimetableSectionsPage.tsx'
import { listed, PLACE, SECTION, sections, SOURCE } from './fixtures.ts'

vi.mock('../../../services/academics/classTimetablesApi.ts')

const read = vi.mocked(api.getTimetableSections)
async function openList(data: TimetableSections, place = PLACE) {
  read.mockResolvedValue(data)
  const view = render(<TimetableSectionsPage source={SOURCE} place={place} />)
  await screen.findByRole('heading', { name: data.is_admin ? 'All sections' : 'Sections in your department' })
  return view
}
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
})

it('says where each section’s timetable stands and opens it', async () => {
  await openList(
    sections([
      listed({ published_from: '2026-08-01', clash_count: 2 }),
      listed({ academic_section_id: 's2', section_name: 'Section B', has_draft: true, published_from: '2027-01-04' }),
      listed({ academic_section_id: 's3', section_name: 'Section C', period: 'upcoming' }),
    ]),
  )
  const [a, b, c] = rows()
  expect(a).toHaveTextContent(/B\.Tech CSE · Semester 1 · Computer Science.*Published2 clashesOpen$/)
  expect(b).toHaveTextContent(/Starts .*4.*2027DraftOpen$/)
  expect(c).toHaveTextContent(/Not begun yetNot made yetMake timetable$/)
  expect(screen.getByRole('link', { name: 'Open: CSE 2026 · Section A' })).toHaveAttribute(
    'href',
    `/timetables/${SECTION}`,
  )
  expect(screen.getByRole('link', { name: 'Period times and holidays' })).toHaveAttribute('href', '/timetables/periods')
})

it('finds sections by any of their names', async () => {
  await openList(
    sections([listed(), listed({ academic_section_id: 's2', section_name: 'Section B', program_name: 'B.Tech ECE' })]),
  )
  const search = screen.getByRole('searchbox', { name: 'Search sections' })
  await userEvent.type(search, 'ece section')
  expect(rows()).toHaveLength(1)
  expect(screen.getByText('Showing 1 of 2 sections')).toBeInTheDocument()
  await userEvent.type(search, ' nothing')
  expect(screen.getByText('No sections match this search.')).toBeInTheDocument()
})

it('sends an administrator to the period times first, and tells a Head who sets them', async () => {
  const { unmount } = await openList(sections([listed()], { schedule_version: 0 }))
  expect(screen.getByRole('link', { name: 'Set period times' })).toHaveAttribute('href', '/timetables/periods')
  unmount()
  queryClient.clear()
  await openList(sections([], { schedule_version: 0, is_admin: false }), { ...PLACE, setsCollegeDay: false })
  expect(screen.getByText(/^An administrator has not set the working days/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Set period times' })).not.toBeInTheDocument()
  expect(screen.getByText('There is no active section in a current or upcoming term.')).toBeInTheDocument()
})

it.each([
  [new AdminApiError(403, 'You do not have permission to perform this action'), false],
  [new AdminApiError(503, 'Timetables need a database update that has not been applied yet.'), true],
])('says why the list is missing (%s)', async (failure, canRetry) => {
  read.mockRejectedValue(failure)
  render(<TimetableSectionsPage source={SOURCE} place={PLACE} />)
  expect(await screen.findByRole('alert')).toHaveTextContent(failure.message)
  expect(screen.queryAllByRole('button', { name: 'Try again' })).toHaveLength(canRetry ? 1 : 0)
})

it('refuses the answer of another institution', async () => {
  read.mockResolvedValue(sections([], { institution_id: 'other' }))
  render(<TimetableSectionsPage source={SOURCE} place={PLACE} />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Timetables are unavailable for this institution.')
})

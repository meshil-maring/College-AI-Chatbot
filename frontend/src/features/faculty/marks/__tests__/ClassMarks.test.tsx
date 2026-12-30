import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classMarksApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { ClassMarksOverview } from '../../../../types/faculty/classMarks.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import ClassMarksPage from '../overview/ClassMarksPage.tsx'
import { ASSESSMENT, assessment, overview, PUBLISHED, SOURCE, studentTotal } from './fixtures.ts'

vi.mock('../../../../services/academics/classMarksApi.ts')

const read = vi.mocked(api.getClassMarks)
const MARKS = `/faculty/classes/${OFFERING}/marks`

async function open(data: ClassMarksOverview = overview()) {
  read.mockResolvedValue(data)
  render(<ClassMarksPage source={SOURCE} offeringId={OFFERING} />)
  await screen.findByRole('heading', { level: 1, name: 'Marks: Programming' })
}
const rows = (table: string) =>
  within(screen.getByRole('region', { name: table }))
    .getAllByRole('row')
    .slice(1)
const tests = () => rows('Table of tests and assignments')
const newLink = () => screen.queryByRole('link', { name: 'New test or assignment' })

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
})

describe('the marks of a class', () => {
  it('lists each test with where it stands, and opens it', async () => {
    await open()
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, expect.any(AbortSignal))
    const [draft, done] = tests()
    expect(draft).toHaveTextContent(/Test 2.*Class test.*Draft.*2 without a mark.*—/)
    expect(within(draft).getByRole('link', { name: 'Enter marks: Test 2' })).toHaveAttribute('href', `${MARKS}/draft-2`)
    expect(done).toHaveTextContent(/Test 1.*Published.*1 marked · 1 absent.*17\.5 of 20/)
    expect(within(done).getByRole('link', { name: 'Correct: Test 1' })).toHaveAttribute(
      'href',
      `${MARKS}/${ASSESSMENT}`,
    )
    expect(newLink()).toHaveAttribute('href', `${MARKS}/new`)
    expect(screen.getByRole('link', { name: 'Class' })).toHaveAttribute('href', `/faculty/classes/${OFFERING}`)
  })

  it('shows each student’s total and finds one', async () => {
    await open(
      overview({
        students: [
          studentTotal('Asha Rao', { total: 38, total_maximum: 50 }),
          studentTotal('Bina Das', { marked_count: 0 }),
        ],
      }),
    )
    expect(rows('Total of each student').map((row) => row.textContent)).toEqual([
      expect.stringContaining('38 of 50'),
      expect.stringContaining('No published marks'),
    ])
    await userEvent.type(screen.getByRole('searchbox'), 'bina')
    expect(rows('Total of each student')).toHaveLength(1)
    expect(screen.getByText('Showing 1 of 2 students')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox'), 'x')
    expect(screen.getByText('No students match this search.')).toBeInTheDocument()
  })

  it('only shows them to a Class In-Charge', async () => {
    const seen = [
      assessment({ ...PUBLISHED, can_change: false }),
      assessment({ assessment_id: 'd', can_change: false }),
    ]
    await open(overview({ is_teacher: false, is_in_charge: true, assessments: seen }))
    expect(newLink()).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^View: / })).toHaveLength(2)
    expect(screen.getByText(/^You can see these marks\. Only the subject teacher/)).toBeInTheDocument()
  })

  it('lets a Head correct, but not add', async () => {
    await open(overview({ is_teacher: false, is_head: true, assessments: [assessment({ ...PUBLISHED })] }))
    expect(newLink()).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Correct: Test 1' })).toBeInTheDocument()
  })

  it('says so when there is nothing yet, or the term has not started', async () => {
    await open(overview({ assessments: [], students: [] }))
    expect(screen.getByText('No test, assignment or practical has been added yet.')).toBeInTheDocument()
    expect(screen.getByText('No students have been placed in this section yet.')).toBeInTheDocument()
    expect(newLink()).toBeInTheDocument()
  })

  it('offers no new test before the first day of the term', async () => {
    await open(overview({ assessments: [], held_from: '2027-01-10' }))
    expect(newLink()).not.toBeInTheDocument()
    expect(screen.getByText(/^You can add one from the first day of the term, .*10.*2027/)).toBeInTheDocument()
  })

  it('shows nothing of a class of another institution, or one that is not theirs', async () => {
    read.mockResolvedValueOnce(overview({ institution_id: 'another' }))
    const { unmount } = render(<ClassMarksPage source={SOURCE} offeringId={OFFERING} />)
    expect(await screen.findByText('Marks are unavailable for this institution.')).toBeInTheDocument()
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()
    unmount()
    queryClient.clear()
    read.mockRejectedValue(new AdminApiError(404, 'This class was not found.'))
    render(<ClassMarksPage source={SOURCE} offeringId={OFFERING} />)
    expect(await screen.findByText(/not found/i)).toBeInTheDocument()
  })
})

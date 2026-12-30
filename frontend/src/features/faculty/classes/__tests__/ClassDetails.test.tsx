import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/myClassesApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import ClassPage from '../ClassPage.tsx'
import ClassSectionPage from '../ClassSectionPage.tsx'
import { classDetails, OFFERING, SECTION, sectionDetails, subjectClass, TENANT } from './fixtures.ts'

vi.mock('../../../../services/academics/myClassesApi.ts')

const SOURCE = { scope: 'scope-1', institutionId: TENANT, token: 'jwt' }
const NOT_FOUND = 'This class was not found, or you do not have access to it.'

function names() {
  return within(screen.getByRole('table', { name: '' }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  window.history.replaceState(null, '', `/faculty/classes/${OFFERING}`)
})

describe('One subject class', () => {
  it('shows the class and each student with their numbers, email and status', async () => {
    vi.mocked(api.getSubjectClass).mockResolvedValue(classDetails())
    render(<ClassPage source={SOURCE} offeringId={OFFERING} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Programming (CS101)' })).toHaveFocus()
    expect(api.getSubjectClass).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, expect.any(AbortSignal))
    expect(screen.getByText('CSE 2026 · Section A · Semester 1 · Odd Term 2026-27')).toBeInTheDocument()
    expect(screen.getByText('Tina Teacher')).toBeInTheDocument()
    expect(screen.getByText('38 registered · 2 not registered yet')).toBeInTheDocument()

    const rows = within(screen.getByRole('region', { name: 'Students of Programming' })).getAllByRole('row')
    const [asha, esha, chitra] = rows.slice(1)
    for (const text of ['Asha Rao', 'REG-ASHA', 'ROLL-ASHA', 'asha@college.test', 'Registered'])
      expect(within(asha).getByText(text)).toBeInTheDocument()
    expect(within(esha).getByText('Inactive')).toBeInTheDocument()
    expect(within(esha).queryByText('Registered')).not.toBeInTheDocument()
    expect(within(chitra).getByText('Not registered yet')).toBeInTheDocument()
    expect(within(chitra).getByText('—')).toBeInTheDocument()
    // Esha has left: still listed, but not counted as a current student.
    expect(screen.getByText('2 students · 1 no longer active')).toBeInTheDocument()
    // Whole-section access belongs to the Class In-Charge and Head of Department.
    expect(screen.queryByRole('link', { name: /View section/ })).not.toBeInTheDocument()
  })

  it.each([
    ['chitra', ['Chitra Sen']],
    ['reg-asha', ['Asha Rao']],
    ['ROLL-ESHA', ['Esha Das']],
    ['asha@college', ['Asha Rao']],
  ])('finds students by %s', async (search, expected) => {
    vi.mocked(api.getSubjectClass).mockResolvedValue(classDetails())
    render(<ClassPage source={SOURCE} offeringId={OFFERING} />)
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search students' }), search)
    expect(names()).toEqual(expected)
    expect(screen.getByText('Showing 1 of 3 students')).toBeInTheDocument()
  })

  it('says when no student matches', async () => {
    vi.mocked(api.getSubjectClass).mockResolvedValue(classDetails())
    render(<ClassPage source={SOURCE} offeringId={OFFERING} />)
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search students' }), 'nobody')
    expect(screen.getByText('No students match this search.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('explains optional subjects and opens the section for those allowed', async () => {
    vi.mocked(api.getSubjectClass).mockResolvedValue(classDetails({ is_required: false, can_open_section: true }))
    render(<ClassPage source={SOURCE} offeringId={OFFERING} />)
    expect(await screen.findByText(/This is an optional subject/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'View section CSE 2026 · Section A' }))
    expect(window.location.pathname).toBe(`/faculty/classes/sections/${SECTION}`)
  })

  it.each([
    ['its teacher', {}, ['View marks', 'View attendance', 'Mark attendance']],
    ['its teacher after the term', { period: 'earlier' as const }, ['View marks', 'View attendance']],
    ['a Class In-Charge', { is_teacher: false, is_in_charge: true }, ['View marks', 'View attendance']],
  ])('leads %s to the marks and the attendance', async (_who, changes, expected) => {
    vi.mocked(api.getSubjectClass).mockResolvedValue(classDetails(changes))
    render(<ClassPage source={SOURCE} offeringId={OFFERING} />)
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: /marks|attendance/ })
    expect(links.map((link) => link.textContent)).toEqual(expected)
    const path = `/faculty/classes/${OFFERING}`
    const paths = [`${path}/marks`, `${path}/attendance`, `${path}/attendance/new`]
    expect(links.map((link) => link.getAttribute('href'))).toEqual(paths.slice(0, expected.length))
  })

  it('hides the class when it is refused, with a way back and no retry', async () => {
    vi.mocked(api.getSubjectClass).mockRejectedValue(new AdminApiError(404, NOT_FOUND, undefined, 'CLASS_NOT_FOUND'))
    render(<ClassPage source={SOURCE} offeringId={OFFERING} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_FOUND)
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'My Classes' }))
    expect(window.location.pathname).toBe('/faculty/classes')
  })

  it('removes a list already on screen when access has ended', async () => {
    vi.mocked(api.getSubjectClass).mockResolvedValueOnce(classDetails())
    render(<ClassPage source={SOURCE} offeringId={OFFERING} />)
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    vi.mocked(api.getSubjectClass).mockRejectedValue(new AdminApiError(404, NOT_FOUND))
    await queryClient.invalidateQueries()
    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_FOUND)
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()
  })
})

describe('One section', () => {
  it('shows its subjects with their teachers and every student', async () => {
    vi.mocked(api.getClassSection).mockResolvedValue(
      sectionDetails({
        classes: [
          subjectClass(),
          subjectClass({ academic_offering_id: 'o-2', subject_name: 'Robotics', is_required: false }),
        ],
      }),
    )
    render(<ClassSectionPage source={SOURCE} sectionId={SECTION} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'CSE 2026 · Section A' })).toHaveFocus()
    const subjects = screen.getByRole('region', { name: 'Subjects of this section' })
    expect(
      within(subjects)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Subject', 'Teacher', 'Students', 'Open'])
    expect(within(subjects).getByText('Optional subject')).toBeInTheDocument()
    const students = screen.getByRole('region', { name: 'Students of this section' })
    expect(within(students).getAllByRole('row')).toHaveLength(4)
  })

  it('covers a section without subjects or students', async () => {
    vi.mocked(api.getClassSection).mockResolvedValue(
      sectionDetails({ classes: [], students: [], registered_count: 0, not_registered_count: 0 }),
    )
    render(<ClassSectionPage source={SOURCE} sectionId={SECTION} />)
    expect(await screen.findByText('No subjects are offered to this section yet.')).toBeInTheDocument()
    expect(screen.getByText('No students have been placed in this section yet.')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})

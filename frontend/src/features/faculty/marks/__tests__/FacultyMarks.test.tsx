import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classMarksApi.ts'
import * as classes from '../../../../services/academics/myClassesApi.ts'
import type { ClassMarksOverview } from '../../../../types/faculty/classMarks.ts'
import { classDetails, myClasses, OFFERING, taught, TENANT } from '../../classes/__tests__/fixtures.ts'
import { invalidateMyClasses } from '../../classes/classQueries.ts'
import { assessmentPath, CLASSES_PATH, classMarksPath, newAssessmentPath } from '../../classes/classRoutes.ts'
import FacultyClasses from '../../classes/FacultyClasses.tsx'
import { ASSESSMENT, assessed, assessment, overview, record, saved, studentTotal } from './fixtures.ts'
import { enter, markOf, press } from './marksPage.tsx'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1',
  role: 'faculty',
  sessionGeneration: 1,
  user: { user_id: 'user-1', institution_id: null as string | null, effective_permissions: ['students.read'] },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/classMarksApi.ts')
vi.mock('../../../../services/academics/myClassesApi.ts')

const MARKS = classMarksPath(OFFERING)
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const follow = async (name: string | RegExp) => userEvent.click(await screen.findByRole('link', { name }))
const start = (path: string) => {
  window.history.replaceState(null, '', path)
  return render(<FacultyClasses />)
}
/** The next read of the class's marks, answered when the test wants to. */
function nextOverview() {
  let answer!: (value: ClassMarksOverview) => void
  vi.mocked(api.getClassMarks).mockReturnValue(new Promise((resolve) => (answer = resolve)))
  return (value: ClassMarksOverview) => act(async () => answer(value))
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  Object.assign(auth, { accessToken: 'jwt-1', sessionGeneration: 1 })
  auth.user = { user_id: 'user-1', institution_id: TENANT, effective_permissions: ['students.read'] }
  vi.mocked(classes.getMyClasses).mockResolvedValue(myClasses({ teaching: [taught()] }))
  vi.mocked(classes.getSubjectClass).mockResolvedValue(classDetails())
  vi.mocked(api.getClassMarks).mockResolvedValue(overview())
  vi.mocked(api.getAssessment).mockResolvedValue(record())
  vi.mocked(api.addAssessment).mockResolvedValue(saved({ version: 1 }))
  vi.mocked(api.saveMarks).mockResolvedValue(saved())
})

describe('marks inside My Classes', () => {
  it('goes from the class list to a new test, its marks, and back to a fresh list', async () => {
    vi.mocked(api.getClassMarks).mockResolvedValue(overview({ assessments: [] }))
    start(CLASSES_PATH)
    await follow('Marks of Programming, CSE 2026 · Section A')
    expect(await heading('Marks: Programming')).toHaveFocus()
    expect(window.location.pathname).toBe(MARKS)
    await follow('New test or assignment')
    expect(await heading('New test or assignment')).toHaveFocus()
    expect(window.location.pathname).toBe(newAssessmentPath(OFFERING))
    await userEvent.type(await screen.findByLabelText('Name'), 'Test 1')
    await userEvent.type(screen.getByLabelText('Maximum marks'), '20')
    await press('Save and enter marks')
    expect(await heading('Test 1')).toHaveFocus()
    expect(window.location.pathname).toBe(assessmentPath(OFFERING, ASSESSMENT))
    await enter('Asha Rao', '15')
    vi.mocked(api.getAssessment).mockResolvedValue(record({ version: 2, students: [assessed('Asha Rao', 15)] }))
    await press('Save draft')
    expect(await screen.findByText('Draft saved')).toBeInTheDocument()
    // The list from before the test was added is not shown while the new one is read.
    const answer = nextOverview()
    await follow('Marks')
    expect(await screen.findByText('Loading marks…')).toBeInTheDocument()
    expect(screen.queryByText('No test, assignment or practical has been added yet.')).not.toBeInTheDocument()
    await answer(overview({ assessments: [assessment({ version: 2, scored_count: 1, missing_count: 1 })] }))
    expect(await screen.findByText('1 marked · 1 without a mark')).toBeInTheDocument()
    await follow('Class')
    expect(await heading('Programming (CS101)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View marks' })).toHaveAttribute('href', MARKS)
  })

  it.each([
    ['marks', MARKS, api.getClassMarks, [OFFERING]],
    ['page for a new test', newAssessmentPath(OFFERING), api.getClassMarks, [OFFERING]],
    ['test', assessmentPath(OFFERING, ASSESSMENT), api.getAssessment, [OFFERING, ASSESSMENT]],
  ])('reads only the %s named in the address', async (_page, path, read, ids) => {
    start(path)
    await waitFor(() => expect(read).toHaveBeenCalledExactlyOnceWith('jwt-1', ...ids, expect.any(AbortSignal)))
    const reads = [api.getClassMarks, api.getAssessment, classes.getMyClasses, classes.getSubjectClass]
    for (const other of reads.filter((item) => item !== read)) expect(other).not.toHaveBeenCalled()
  })

  it('never shows one sign-in the marks another has read, and keeps the token out of the cache', async () => {
    const { rerender } = start(MARKS)
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    Object.assign(auth, { accessToken: 'jwt-2', sessionGeneration: 2 })
    auth.user = { ...auth.user, user_id: 'user-2' }
    vi.mocked(api.getClassMarks).mockResolvedValue(overview({ students: [studentTotal('Dev Nair')] }))
    rerender(<FacultyClasses />)
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()
    expect(await screen.findByText('Dev Nair')).toBeInTheDocument()
    expect(api.getClassMarks).toHaveBeenLastCalledWith('jwt-2', OFFERING, expect.any(AbortSignal))
    const keys = queryClient.getQueryCache().getAll()
    expect(JSON.stringify(keys.map((query) => query.queryKey))).not.toContain('jwt')
  })

  it('reads the students again after one of them moved to another section', async () => {
    start(MARKS)
    expect(await screen.findByText('Bina Das')).toBeInTheDocument()
    vi.mocked(api.getClassMarks).mockResolvedValue(overview({ students: [studentTotal('Asha Rao')] }))
    await invalidateMyClasses()
    await waitFor(() => expect(screen.queryByText('Bina Das')).not.toBeInTheDocument())
    expect(screen.getByText('Asha Rao')).toBeInTheDocument()
  })

  it('does not carry marks typed for one test into another, also one already read', async () => {
    const other = ASSESSMENT.replace(/a$/, 'b')
    vi.mocked(api.getAssessment).mockImplementation(async (_token, _offering, assessment_id) =>
      record({ assessment_id, name: assessment_id === other ? 'Test 2' : 'Test 1' }),
    )
    const go = (id: string) =>
      act(() => {
        window.history.replaceState(null, '', assessmentPath(OFFERING, id))
        window.dispatchEvent(new PopStateEvent('popstate'))
      })
    start(assessmentPath(OFFERING, other))
    expect(await heading('Test 2')).toBeInTheDocument()
    go(ASSESSMENT)
    expect(await heading('Test 1')).toBeInTheDocument()
    await enter('Asha Rao', '15')
    go(other)
    expect(await heading('Test 2')).toBeInTheDocument()
    expect(markOf('Asha Rao')).toHaveValue('')
    go(ASSESSMENT)
    expect(await heading('Test 1')).toBeInTheDocument()
    expect(markOf('Asha Rao')).toHaveValue('15')
    await press('Discard them')
  })
})

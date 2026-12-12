import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classAttendanceApi.ts'
import * as classes from '../../../../services/academics/myClassesApi.ts'
import type { ClassRegister } from '../../../../types/attendance.ts'
import { classDetails, myClasses, OFFERING, taught, TENANT } from '../../classes/__tests__/fixtures.ts'
import { invalidateMyClasses } from '../../classes/classQueries.ts'
import { classAttendancePath, CLASSES_PATH, markClassPath, markedClassPath } from '../../classes/classRoutes.ts'
import FacultyClasses from '../../classes/FacultyClasses.tsx'
import { heldClass, markedClass, register, registerStudent, saved, SESSION } from './fixtures.ts'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1',
  role: 'faculty',
  sessionGeneration: 1,
  user: { user_id: 'user-1', institution_id: null as string | null, effective_permissions: ['students.read'] },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/classAttendanceApi.ts')
vi.mock('../../../../services/academics/myClassesApi.ts')

const ATTENDANCE = classAttendancePath(OFFERING)
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const start = (path: string) => {
  window.history.replaceState(null, '', path)
  return render(<FacultyClasses />)
}
/** The next read of the class's attendance, answered when the test wants to. */
function nextRegister() {
  let answer!: (value: ClassRegister) => void
  vi.mocked(api.getClassRegister).mockReturnValue(new Promise((resolve) => (answer = resolve)))
  return (value: ClassRegister) => act(async () => answer(value))
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  Object.assign(auth, { accessToken: 'jwt-1', sessionGeneration: 1 })
  auth.user = { user_id: 'user-1', institution_id: TENANT, effective_permissions: ['students.read'] }
  vi.mocked(classes.getMyClasses).mockResolvedValue(myClasses({ teaching: [taught()] }))
  vi.mocked(classes.getSubjectClass).mockResolvedValue(classDetails())
  vi.mocked(api.getClassRegister).mockResolvedValue(register())
  vi.mocked(api.getMarkedClass).mockResolvedValue(markedClass())
  vi.mocked(api.markClass).mockResolvedValue(saved())
})

describe('attendance inside My Classes', () => {
  it('goes from the class list to a saved class and opens it for a correction', async () => {
    start(CLASSES_PATH)
    await userEvent.click(await screen.findByRole('link', { name: 'Attendance of Programming, CSE 2026 · Section A' }))
    expect(await heading('Attendance: Programming')).toHaveFocus()
    expect(window.location.pathname).toBe(ATTENDANCE)
    await userEvent.click(screen.getByRole('link', { name: 'Mark attendance' }))
    expect(await heading('Mark attendance')).toHaveFocus()
    expect(window.location.pathname).toBe(markClassPath(OFFERING))
    await userEvent.click(await screen.findByRole('button', { name: 'Mark everyone present' }))
    const answer = nextRegister()
    await userEvent.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(await screen.findByText('Attendance saved')).toBeInTheDocument()
    // Until the class just saved has been read, the list from before it is not shown.
    expect(await screen.findByText('Loading attendance…')).toBeInTheDocument()
    expect(screen.queryByText('No class has been marked yet.')).not.toBeInTheDocument()
    await answer(register({ sessions: [heldClass()] }))
    expect(await heading('Attendance: Programming')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('link', { name: /^Correct the class of/ }))
    expect(await heading(/^Attendance on .*12.*2026$/)).toHaveFocus()
    expect(window.location.pathname).toBe(markedClassPath(OFFERING, SESSION))
    await userEvent.click(screen.getByRole('link', { name: 'Attendance' }))
    await userEvent.click(screen.getByRole('link', { name: 'Class' }))
    expect(await heading('Programming (CS101)')).toBeInTheDocument()
  })

  it('does not show the numbers from before a correction when going back', async () => {
    vi.mocked(api.getClassRegister).mockResolvedValue(register({ sessions: [heldClass()] }))
    vi.mocked(api.correctClass).mockResolvedValue(saved({ version: 2, changed_count: 1 }))
    start(ATTENDANCE)
    await userEvent.click(await screen.findByRole('link', { name: /^Correct the class of/ }))
    const bina = await screen.findByRole('radiogroup', { name: 'Bina Das' })
    await userEvent.click(within(bina).getByRole('radio', { name: 'Late' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save corrections' }))
    expect(await screen.findByText('Attendance corrected')).toBeInTheDocument()
    const answer = nextRegister()
    await userEvent.click(screen.getByRole('link', { name: 'Attendance' }))
    expect(await screen.findByText('Loading attendance…')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Correct the class of/ })).not.toBeInTheDocument()
    await answer(register({ sessions: [heldClass({ version: 2 })] }))
    expect(await screen.findByRole('link', { name: /^Correct the class of/ })).toBeInTheDocument()
  })

  it.each([
    ['attendance', ATTENDANCE, api.getClassRegister, [OFFERING]],
    ['page for a new class', markClassPath(OFFERING), api.getClassRegister, [OFFERING]],
    ['class already marked', markedClassPath(OFFERING, SESSION), api.getMarkedClass, [OFFERING, SESSION]],
  ])('reads only the %s named in the address', async (_page, path, read, ids) => {
    start(path)
    await waitFor(() => expect(read).toHaveBeenCalledExactlyOnceWith('jwt-1', ...ids, expect.any(AbortSignal)))
    const reads = [api.getClassRegister, api.getMarkedClass, classes.getMyClasses, classes.getSubjectClass]
    for (const other of reads.filter((item) => item !== read)) expect(other).not.toHaveBeenCalled()
  })

  it('never shows one sign-in the attendance another has read, and keeps the token out of the cache', async () => {
    const { rerender } = start(ATTENDANCE)
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    Object.assign(auth, { accessToken: 'jwt-2', sessionGeneration: 2 })
    auth.user = { ...auth.user, user_id: 'user-2' }
    vi.mocked(api.getClassRegister).mockResolvedValue(register({ students: [registerStudent('Dev Nair')] }))
    rerender(<FacultyClasses />)
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()
    expect(await screen.findByText('Dev Nair')).toBeInTheDocument()
    expect(api.getClassRegister).toHaveBeenLastCalledWith('jwt-2', OFFERING, expect.any(AbortSignal))
    const keys = queryClient
      .getQueryCache()
      .getAll()
      .map((query) => query.queryKey)
    expect(JSON.stringify(keys)).not.toContain('jwt')
  })

  it('reads the students again after one of them moved to another section', async () => {
    start(ATTENDANCE)
    expect(await screen.findByText('Bina Das')).toBeInTheDocument()
    vi.mocked(api.getClassRegister).mockResolvedValue(register({ students: [registerStudent('Asha Rao')] }))
    await invalidateMyClasses()
    await waitFor(() => expect(screen.queryByText('Bina Das')).not.toBeInTheDocument())
    expect(screen.getByText('Asha Rao')).toBeInTheDocument()
  })

  it('does not keep a half-made correction for another class, also one already read', async () => {
    const other = SESSION.replace(/a$/, 'b')
    vi.mocked(api.getMarkedClass).mockImplementation(async (_token, _offering, session_id) =>
      markedClass({ session_id, class_number: session_id === other ? 2 : 1, classes_that_day: 2 }),
    )
    const go = (session: string) =>
      act(() => {
        window.history.replaceState(null, '', markedClassPath(OFFERING, session))
        window.dispatchEvent(new PopStateEvent('popstate'))
      })
    start(markedClassPath(OFFERING, other))
    expect(await heading(/, class 2$/)).toBeInTheDocument()
    go(SESSION)
    expect(await heading(/, class 1$/)).toBeInTheDocument()
    const bina = screen.getByRole('radiogroup', { name: 'Bina Das' })
    await userEvent.click(within(bina).getByRole('radio', { name: 'Late' }))
    expect(screen.getByText('1 change to save')).toBeInTheDocument()
    go(other)
    expect(await heading(/, class 2$/)).toBeInTheDocument()
    expect(screen.getByText('No changes yet')).toBeInTheDocument()
  })
})

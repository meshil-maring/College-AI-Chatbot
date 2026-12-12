import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/myClassesApi.ts'
import { invalidateMyClasses } from '../classQueries.ts'
import { classSectionPath, CLASSES_PATH, subjectClassPath } from '../classRoutes.ts'
import FacultyClasses from '../FacultyClasses.tsx'
import { classDetails, myClasses, OFFERING, SECTION, sectionDetails, taught, TENANT } from './fixtures.ts'

const auth = vi.hoisted(() => ({
  accessToken: 'jwt-1' as string | null,
  role: 'faculty',
  sessionGeneration: 1,
  user: {
    user_id: 'user-1',
    institution_id: null as string | null,
    effective_permissions: ['students.read'],
  },
}))
vi.mock('../../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../../services/academics/myClassesApi.ts')

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  auth.accessToken = 'jwt-1'
  auth.sessionGeneration = 1
  auth.user = { user_id: 'user-1', institution_id: TENANT, effective_permissions: ['students.read'] }
  vi.mocked(api.getMyClasses).mockResolvedValue(myClasses({ teaching: [taught()] }))
  vi.mocked(api.getSubjectClass).mockResolvedValue(classDetails({ can_open_section: true }))
  vi.mocked(api.getClassSection).mockResolvedValue(sectionDetails())
  window.history.replaceState(null, '', CLASSES_PATH)
})

describe('My Classes for the signed-in faculty member', () => {
  it('follows the links from the list to a class, its section and back', async () => {
    render(<FacultyClasses />)
    await userEvent.click(await screen.findByRole('link', { name: /^View students of Programming/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Programming (CS101)' })).toHaveFocus()
    await userEvent.click(screen.getByRole('link', { name: /^View section/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'CSE 2026 · Section A' })).toHaveFocus()
    await userEvent.click(screen.getByRole('link', { name: 'My Classes' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'My Classes' })).toBeInTheDocument()
    expect(window.location.pathname).toBe(CLASSES_PATH)
  })

  it.each([
    ['class', subjectClassPath(OFFERING), api.getSubjectClass, OFFERING],
    ['section', classSectionPath(SECTION), api.getClassSection, SECTION],
  ])('reads only the %s named in the address', async (_page, path, read, id) => {
    window.history.replaceState(null, '', path)
    render(<FacultyClasses />)
    await waitFor(() => expect(read).toHaveBeenCalledExactlyOnceWith('jwt-1', id, expect.any(AbortSignal)))
    expect(api.getMyClasses).not.toHaveBeenCalled()
  })

  it.each([
    ['institution', () => (auth.user.institution_id = null)],
    ['session', () => (auth.accessToken = null)],
  ])('reads nothing without a verified %s', (_missing, remove) => {
    remove()
    render(<FacultyClasses />)
    expect(screen.getByRole('status')).toHaveTextContent('Your classes are unavailable for this account.')
    expect(api.getMyClasses).not.toHaveBeenCalled()
  })

  it('never shows one sign-in the classes of another, and keeps the token out of the cache', async () => {
    const { rerender } = render(<FacultyClasses />)
    expect(await screen.findByText('Programming')).toBeInTheDocument()
    auth.sessionGeneration = 2
    auth.accessToken = 'jwt-2'
    auth.user = { ...auth.user, user_id: 'user-2' }
    vi.mocked(api.getMyClasses).mockResolvedValue(myClasses())
    rerender(<FacultyClasses />)
    expect(screen.queryByText('Programming')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'No classes yet' })).toBeInTheDocument()
    expect(api.getMyClasses).toHaveBeenLastCalledWith('jwt-2', expect.any(AbortSignal))
    const keys = queryClient.getQueryCache().getAll()
    expect(JSON.stringify(keys.map((query) => query.queryKey))).not.toContain('jwt')
  })

  it('reads the open page again after teaching or a placement changed', async () => {
    render(<FacultyClasses />)
    expect(await screen.findByText('38 registered')).toBeInTheDocument()
    vi.mocked(api.getMyClasses).mockResolvedValue(myClasses({ teaching: [taught({ registered_count: 39 })] }))
    await invalidateMyClasses()
    expect(await screen.findByText('39 registered')).toBeInTheDocument()
  })
})

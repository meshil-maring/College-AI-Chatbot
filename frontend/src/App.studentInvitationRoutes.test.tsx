import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.tsx'
import { ACCESS_TOKEN_STORAGE_KEY, REFRESH_TOKEN_STORAGE_KEY } from './features/auth/session/AuthProvider.tsx'
import { authenticate, fetchCurrentUser, revokeSession } from './services/auth/auth.ts'
import type { AuthRole, CurrentUser } from './types/auth.ts'

vi.mock('./services/auth/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/auth/auth.ts')>()),
  authenticate: vi.fn(),
  fetchCurrentUser: vi.fn(),
  revokeSession: vi.fn(),
}))
vi.mock('./features/admin/AdminShell.tsx', () => ({ default: () => <div>Admin workspace</div> }))
vi.mock('./features/student/workspace/StudentShell.tsx', () => ({ default: () => <div>Student workspace</div> }))
vi.mock('./features/faculty/workspace/FacultyShell.tsx', () => ({ default: () => <div>Faculty workspace</div> }))
vi.mock('./features/staff/StaffShell.tsx', () => ({ default: () => <div>Staff workspace</div> }))

const invitationPath = '/signup/student?institution=QUEST123'
const savedToken = 'synthetic-existing-session'
const currentUser = (role: AuthRole): CurrentUser => ({
  authenticated: true,
  user_id: 'test-user',
  auth_user_id: 'test-auth-user',
  email: 'test@example.edu',
  role,
  institution_id: 'test-institution',
})

function saveSession(role: AuthRole) {
  window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, savedToken)
  vi.mocked(fetchCurrentUser).mockResolvedValue(currentUser(role))
}

beforeEach(() => {
  vi.resetAllMocks()
  window.localStorage.clear()
  window.history.replaceState(null, '', invitationPath)
  vi.mocked(revokeSession).mockResolvedValue(undefined)
})

afterEach(() => {
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('student invitation routes with existing sessions', () => {
  it.each(['admin', 'staff', 'faculty', 'super_admin', 'student'] as const)(
    'keeps an existing %s session on the student registration page until account switching is chosen',
    async (role) => {
      saveSession(role)
      render(<App />)
      expect(await screen.findByRole('heading', { name: 'Student registration' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Sign out and continue' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Continue with current account' })).toHaveAttribute('href', '/')
      expect(screen.queryByText(/^(Admin|Staff|Faculty|Student) workspace$/)).not.toBeInTheDocument()
      expect(revokeSession).not.toHaveBeenCalled()
      expect(window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe(savedToken)
      expect(window.location.pathname + window.location.search).toBe(invitationPath)
    },
  )

  it('signs out the existing account and opens the requested student registration with its institution code', async () => {
    saveSession('admin')
    window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'synthetic-refresh-session')
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Sign out and continue' }))
    expect(await screen.findByLabelText('Full Name')).toBeInTheDocument()
    expect(screen.getByLabelText('Institution Code')).toHaveValue('QUEST123')
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument()
    expect(revokeSession).toHaveBeenCalledExactlyOnceWith(savedToken)
    expect(window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull()
    expect(window.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull()
    expect(screen.queryByText('Admin workspace')).not.toBeInTheDocument()
    expect(authenticate).not.toHaveBeenCalled()
    expect(window.location.pathname + window.location.search).toBe(invitationPath)
  })

  it.each([
    ['/login/student?institution=QUEST123&register=1', '/signup/student?institution=QUEST123'],
    ['/login/faculty?register=1', '/signup/faculty'],
    ['/login/staff/?register=1', '/signup/staff'],
  ])('moves the old registration link %s to %s', async (oldPath, newPath) => {
    window.history.replaceState(null, '', oldPath)
    render(<App />)
    expect(await screen.findByLabelText('Full Name')).toBeInTheDocument()
    expect(window.location.pathname + window.location.search).toBe(newPath)
  })

  it.each([
    ['faculty', 'Faculty registration'],
    ['staff', 'Staff registration'],
  ] as const)('opens %s signup on its own page and asks a signed-in user to switch first', async (type, heading) => {
    window.history.replaceState(null, '', `/signup/${type}`)
    saveSession('admin')
    const user = userEvent.setup()
    render(<App />)
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out and continue' }))
    expect(await screen.findByText(new RegExp(`${heading}\. Submit your details`, 'i'))).toBeInTheDocument()
    expect(screen.queryByLabelText('Register Number')).not.toBeInTheDocument()
    expect(authenticate).not.toHaveBeenCalled()
  })

  it('sends a retired student sign-in link to the shared sign-in without signing anyone out', async () => {
    window.history.replaceState(null, '', '/login/student?institution=QUEST123')
    saveSession('admin')
    render(<App />)
    expect(window.location.pathname + window.location.search).toBe('/login?institution=QUEST123')
    await waitFor(() => expect(fetchCurrentUser).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Sign out and continue' })).not.toBeInTheDocument()
    expect(revokeSession).not.toHaveBeenCalled()
  })

  it('opens registration directly for a student without an existing session', async () => {
    render(<App />)
    expect(await screen.findByLabelText('Institution Code')).toHaveValue('QUEST123')
    expect(screen.getByLabelText('Full Name')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign out and continue' })).not.toBeInTheDocument()
    expect(fetchCurrentUser).not.toHaveBeenCalled()
    expect(revokeSession).not.toHaveBeenCalled()
  })

  it('waits for the saved session to be checked before choosing the student entry screen', () => {
    saveSession('admin')
    vi.mocked(fetchCurrentUser).mockImplementation(() => new Promise(() => {}))
    render(<App />)
    expect(screen.getByText('Restoring your session…')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign out and continue' })).not.toBeInTheDocument()
    expect(screen.queryByText('Admin workspace')).not.toBeInTheDocument()
    expect(revokeSession).not.toHaveBeenCalled()
  })

  it('keeps the ordinary student dashboard available to an already signed-in student', async () => {
    // The sign-in page forwards a signed-in visitor to '/', where the workspace opens.
    window.history.replaceState(null, '', '/')
    saveSession('student')
    render(<App />)
    expect(await screen.findByText('Student workspace')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign out and continue' })).not.toBeInTheDocument()
    expect(revokeSession).not.toHaveBeenCalled()
  })
})

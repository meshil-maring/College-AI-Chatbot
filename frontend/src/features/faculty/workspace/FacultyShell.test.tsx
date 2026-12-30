/**
 * Phase 6.17 — Faculty shell tests.
 *
 * The shell is selected from the server-authoritative /auth/me role; these
 * tests verify the faculty navigation, active state, assistant entry, and
 * that no admin surface is ever rendered for the faculty role.
 */

/// <reference types="vitest/globals" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FacultyShell from './FacultyShell.tsx'
import type { CurrentUser } from '../../../types/auth.ts'

const authState = vi.hoisted(() => ({
  status: 'authenticated' as string,
  user: null as CurrentUser | null,
  role: null as string | null,
  accessToken: 'test-token' as string | null,
  error: null as string | null,
  login: vi.fn(),
  logout: vi.fn(),
}))

vi.mock('../../auth/session/AuthProvider.tsx', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => authState,
}))

const chatShellSpy = vi.hoisted(() => vi.fn())
vi.mock('../../chat/ChatShell.tsx', () => ({
  default: function ChatShellMock() {
    chatShellSpy('ChatShell rendered')
    return <div>ChatShellMock</div>
  },
}))
vi.mock('../classes/FacultyClasses.tsx', () => ({ default: () => <h1>My Classes</h1> }))
const FACULTY_USER: CurrentUser = {
  authenticated: true,
  user_id: '11111111-1111-1111-1111-111111111111',
  auth_user_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  email: 'faculty@college.edu',
  role: 'faculty',
  institution_id: '30000000-0000-0000-0000-000000000001',
}
/** Never answers, so each test sees what the shell shows and asks for by itself. */
const fetch = vi.fn((_url: string) => new Promise<Response>(() => {}))
const requested = () => fetch.mock.calls.map(([url]) => String(url).replace(/^.*(?=\/v1\/)/, '')).sort()
const heading = (name: string | RegExp) => screen.getByRole('heading', { name, level: 1 })

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  fetch.mockClear()
  vi.stubGlobal('fetch', fetch)
  authState.status = 'authenticated'
  authState.user = FACULTY_USER
  authState.role = 'faculty'
  authState.accessToken = 'test-token'
  authState.error = null
  authState.logout.mockReset()
  chatShellSpy.mockClear()
})

afterEach(() => {
  // Never leak the stubbed request function to other tests.
  vi.unstubAllGlobals()
})

describe('faculty identity workspace', () => {
  it('starts on the dashboard and reads only the member’s own pages', () => {
    render(<FacultyShell />)
    expect(heading(/^Good (morning|afternoon|evening)/)).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Faculty navigation' })
    expect(
      within(nav)
        .getAllByRole('button')
        .map((item) => item.textContent),
    ).toEqual(['Dashboard', 'Profile', 'My Classes', 'My Timetable', 'Notices', 'Learning Resources', 'AI Assistant'])
    expect(screen.getByRole('button', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    // The transfer check stays pending here, so the Head of Department pages and reads stay away.
    expect(requested()).toEqual([
      '/v1/members/me/notices?limit=20',
      '/v1/members/me/profile',
      '/v1/my-classes',
      '/v1/my-timetable/teaching',
      '/v1/transfer-reviews?status=open',
    ])
  })
  it('opens the assistant from its URL and supports browser navigation', async () => {
    window.history.replaceState({}, '', '/faculty/assistant')
    render(<FacultyShell />)
    expect(screen.getByText('ChatShellMock')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Profile', exact: true }))
    expect(window.location.pathname).toBe('/faculty/profile')
    expect(heading('Profile')).toBeInTheDocument()
  })
  it('opens My Classes from the menu and from a link to one class', async () => {
    const { unmount } = render(<FacultyShell />)
    await userEvent.click(screen.getByRole('button', { name: 'My Classes', exact: true }))
    expect(window.location.pathname).toBe('/faculty/classes')
    expect(screen.getAllByRole('heading', { level: 1 }).map((item) => item.textContent)).toEqual(['My Classes'])
    unmount()
    window.history.replaceState({}, '', '/faculty/classes/40000000-0000-4000-8000-00000000000a')
    render(<FacultyShell />)
    expect(heading('My Classes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'My Classes' })).toHaveAttribute('aria-current', 'page')
  })
  it('opens My Timetable from the menu and from its address', async () => {
    const { unmount } = render(<FacultyShell />)
    await userEvent.click(screen.getByRole('button', { name: 'My Timetable' }))
    expect(window.location.pathname).toBe('/faculty/my-timetable')
    unmount()
    render(<FacultyShell />)
    expect(heading('My Timetable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'My Timetable' })).toHaveAttribute('aria-current', 'page')
  })
  it.each(['classes', 'my-timetable'])('keeps /faculty/%s closed to faculty who may not read students', (page) => {
    authState.user = { ...FACULTY_USER, effective_permissions: ['profile.own.read'] }
    window.history.replaceState({}, '', `/faculty/${page}`)
    render(<FacultyShell />)
    expect(heading(/^Good /)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^My / })).not.toBeInTheDocument()
    expect(requested()).toEqual(['/v1/members/me/profile', '/v1/transfer-reviews?status=open'])
  })
  it('does not restore a removed academic route', () => {
    window.history.replaceState({}, '', '/faculty/attendance')
    render(<FacultyShell />)
    expect(heading(/^Good /)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Attendance' })).not.toBeInTheDocument()
  })
  it('opens the published notices from the menu and from the bell in the top bar', async () => {
    render(<FacultyShell />)
    await userEvent.click(screen.getByRole('button', { name: 'Notices', exact: true }))
    expect(window.location.pathname).toBe('/faculty/notices')
    expect(heading('Notices')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Profile', exact: true }))
    await userEvent.click(screen.getByRole('button', { name: 'View notices' }))
    expect(heading('Notices')).toBeInTheDocument()
  })
  it('offers no bell to faculty who may not read notices', () => {
    authState.user = { ...FACULTY_USER, effective_permissions: ['profile.own.read'] }
    render(<FacultyShell />)
    expect(screen.queryByRole('button', { name: 'View notices' })).not.toBeInTheDocument()
  })
  it('offers sign out and hides navigation with no identity', async () => {
    const { rerender } = render(<FacultyShell />)
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(authState.logout).toHaveBeenCalledOnce()
    authState.user = null
    rerender(<FacultyShell />)
    expect(screen.queryByRole('navigation', { name: 'Faculty navigation' })).not.toBeInTheDocument()
  })
})

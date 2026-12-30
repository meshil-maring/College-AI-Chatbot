import { screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import { ACCESS_TOKEN_STORAGE_KEY } from '../../../auth/session/AuthProvider.tsx'
import { NOTICES, PROFILE, RESOURCES } from '../../__tests__/studentTestFixtures.ts'
vi.mock('../../../chat/ChatShell.tsx', () => ({ default: () => <div>AI chat</div> }))

export const token = 'synthetic-student-session'

const institutionId = 'synthetic-tenant'

/** The dashboard is the first student page; its heading greets by time of day. */
const dashboardHeading = { name: /^Good (morning|afternoon|evening)/, level: 1 }

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

export const failure = (code: string, status = 403) =>
  json({ error: { code, message: 'private backend details' } }, status)

export let profileReply: () => Response | Promise<Response>

export let meReply: () => Response | Promise<Response>

export let noticesReply: () => Response | Promise<Response>

export let refreshReply: () => Response | Promise<Response>

beforeEach(() => {
  // Saved sessions open the workspace at '/'. The sign-in page only forwards
  // signed-in visitors there with a full page load, which jsdom cannot perform.
  window.history.replaceState({}, '', '/')
  window.localStorage.clear()
  window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token)
  profileReply = () => json(PROFILE)
  meReply = () =>
    json({
      authenticated: true,
      user_id: 'synthetic-user',
      auth_user_id: 'synthetic-auth',
      email: 'student@example.test',
      role: 'student',
      institution_id: institutionId,
    })
  noticesReply = () => json(NOTICES)
  refreshReply = () =>
    json({
      access_token: 'synthetic-renewed-session',
      refresh_token: 'synthetic-renewed-refresh',
      expires_in: 3600,
      message: 'Login successful.',
      user: { id: 'synthetic-auth', email: 'student@example.test' },
    })
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string) => {
      if (input.endsWith('/auth/me')) return Promise.resolve(meReply())
      if (input.endsWith('/auth/refresh')) return Promise.resolve(refreshReply())
      if (input.endsWith('/profile')) return Promise.resolve(profileReply())
      if (input.includes('/notices?')) return Promise.resolve(noticesReply())
      if (input.includes('/resources?')) return Promise.resolve(json(RESOURCES))
      if (input.endsWith('/semester-registrations'))
        return Promise.resolve(json({ institution_id: institutionId, items: [] }))
      if (input.endsWith('/my-attendance'))
        return Promise.resolve(
          json({ institution_id: institutionId, teacher_days: 7, minimum_percent: 75, subjects: [] }),
        )
      if (input.endsWith('/my-marks'))
        return Promise.resolve(json({ institution_id: institutionId, teacher_days: 7, subjects: [] }))
      if (input.endsWith('/transfer-requests'))
        return Promise.resolve(json({ institution_id: institutionId, current: null, options: [], requests: [] }))
      if (input.endsWith('/auth/logout')) return Promise.resolve(json({ message: 'Signed out' }))
      if (input.endsWith('/auth/dev-status')) return Promise.resolve(json({ dev_test_mode: false }))
      return Promise.reject(new Error('Unexpected request in offline fixture'))
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

export function academicCalls() {
  const academicPath =
    /\/(my-attendance|my-marks|attendance|results|test-results|notices|resources|semester-registrations|transfer-requests)/
  return vi.mocked(fetch).mock.calls.filter(([url]) => academicPath.test(String(url)))
}

/** Wait until the dashboard is open and its notice has loaded. */
export async function findDashboard() {
  expect(await screen.findByRole('heading', dashboardHeading)).toBeInTheDocument()
  expect(await screen.findByText('Exam schedule update')).toBeInTheDocument()
}

export function expectNoStudentViews() {
  expect(screen.queryByRole('navigation', { name: 'Student navigation' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', dashboardHeading)).not.toBeInTheDocument()
  expect(screen.queryByText('AI chat')).not.toBeInTheDocument()
  expect(academicCalls()).toHaveLength(0)
}

export function setMeReply(value: typeof meReply) {
  meReply = value
}

export function setNoticesReply(value: typeof noticesReply) {
  noticesReply = value
}

export function setProfileReply(value: typeof profileReply) {
  profileReply = value
}

export function setRefreshReply(value: typeof refreshReply) {
  refreshReply = value
}

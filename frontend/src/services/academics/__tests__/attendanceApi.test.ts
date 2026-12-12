import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminApiError } from '../../admin/http.ts'
import { correctClass, getClassRegister, getMarkedClass, markClass, removeClass } from '../classAttendanceApi.ts'
import { getMyAttendance, getMySubjectAttendance } from '../myAttendanceApi.ts'

const fetchMock = vi.fn()
const CLASS = '/api/v1/my-classes/class%2F1/attendance'

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('{"ok":true}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('attendance requests', () => {
  it.each([
    ['the attendance of a class', () => getClassRegister('jwt', 'class/1'), 'GET', CLASS],
    ['one class held', () => getMarkedClass('jwt', 'class/1', 'held/2'), 'GET', `${CLASS}/held%2F2`],
    ['the student’s own subjects', () => getMyAttendance('jwt'), 'GET', '/api/v1/my-attendance'],
    [
      'the student’s own marks',
      () => getMySubjectAttendance('jwt', 'class/1'),
      'GET',
      '/api/v1/my-attendance/class%2F1',
    ],
    ['a class to remove', () => removeClass('jwt', 'class/1', 'held/2', 3), 'DELETE', `${CLASS}/held%2F2?version=3`],
  ])('asks for %s with the token and nothing else', async (_what, send, method, url) => {
    expect(await send()).toEqual({ ok: true })
    const [address, options] = fetchMock.mock.calls[0]
    expect([address, options.method, options.body]).toEqual([url, method, undefined])
    expect(options.headers).toEqual({ Authorization: 'Bearer jwt' })
  })

  it('sends a new class and a correction as entered', async () => {
    const marks = { held_on: '2026-12-12', class_number: 1, marks: { s1: 'present' as const } }
    const corrections = { version: 2, marks: { s1: null, s2: 'late' as const } }
    await markClass('jwt', 'class/1', marks)
    await correctClass('jwt', 'class/1', 'held/2', corrections)
    expect(fetchMock.mock.calls.map(([url, { method, body }]) => [url, method, JSON.parse(body)])).toEqual([
      [CLASS, 'POST', marks],
      [`${CLASS}/held%2F2`, 'PATCH', corrections],
    ])
  })

  it('reports the server’s own reason and code', async () => {
    const detail = 'Only a Head of Department can change this class now.'
    const body = JSON.stringify({ detail, error: { code: 'ATTENDANCE_LOCKED' } })
    fetchMock.mockResolvedValue(new Response(body, { status: 403, headers: { 'content-type': 'application/json' } }))
    const failure = await removeClass('jwt', 'c', 'h', 1).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AdminApiError)
    expect(failure).toMatchObject({ status: 403, code: 'ATTENDANCE_LOCKED', message: detail })
  })
})

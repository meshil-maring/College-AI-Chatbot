import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getMyTeachingTimetable, getMyTimetable } from '../myTimetableApi.ts'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('{"ok":true}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

it.each([
  ['a student’s week', () => getMyTimetable('jwt', null), '/api/v1/my-timetable'],
  ['a student’s other week', () => getMyTimetable('jwt', '2027-01-04'), '/api/v1/my-timetable?day=2027-01-04'],
  ['a teacher’s week', () => getMyTeachingTimetable('jwt', null), '/api/v1/my-timetable/teaching'],
  [
    'a teacher’s other week',
    () => getMyTeachingTimetable('jwt', '2027-01-04'),
    '/api/v1/my-timetable/teaching?day=2027-01-04',
  ],
])('asks for %s with the token, and names nobody', async (_what, send, url) => {
  expect(await send()).toEqual({ ok: true })
  const [address, options] = fetchMock.mock.calls[0]
  expect([address, options.method, options.body]).toEqual([url, 'GET', undefined])
  expect(options.headers).toEqual({ Authorization: 'Bearer jwt' })
})

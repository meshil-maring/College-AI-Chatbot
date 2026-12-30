import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addHoliday,
  getCollegeSchedule,
  getSectionTimetable,
  getTimetableSections,
  publishTimetable,
  removeHoliday,
  removeTimetable,
  saveCollegeSchedule,
  saveDraft,
} from '../classTimetablesApi.ts'

const fetchMock = vi.fn()
const DAY = '/api/v1/college-schedule'
const ONE = '/api/v1/class-timetables/section%2F1'

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('{"ok":true}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('timetable requests', () => {
  it.each([
    ['the college day', () => getCollegeSchedule('jwt'), 'GET', DAY],
    ['every section', () => getTimetableSections('jwt'), 'GET', '/api/v1/class-timetables'],
    ['one section', () => getSectionTimetable('jwt', 'section/1'), 'GET', ONE],
    ['a holiday to remove', () => removeHoliday('jwt', 'day/2'), 'DELETE', `${DAY}/holidays/day%2F2`],
    ['a draft to discard', () => removeTimetable('jwt', 'section/1', 'tt/2', 4), 'DELETE', `${ONE}/tt%2F2?version=4`],
  ])('asks for %s with the token and nothing else', async (_what, send, method, url) => {
    expect(await send()).toEqual({ ok: true })
    const [address, options] = fetchMock.mock.calls[0]
    expect([address, options.method, options.body]).toEqual([url, method, undefined])
    expect(options.headers).toEqual({ Authorization: 'Bearer jwt' })
  })

  it('sends the college day, a holiday, a week and a publish as entered', async () => {
    const day = { version: 0, time_zone: 'Asia/Kolkata', working_days: [1], periods: [] }
    const holiday = { name: 'Republic Day', starts_on: '2027-01-26', ends_on: '2027-01-26' }
    const entry = { weekday: 1, period_id: 'p1', academic_offering_id: 'o1', room: null, for_group: false }
    const week = { version: 2, starts_on: '2026-12-21', entries: [entry] }
    await saveCollegeSchedule('jwt', day)
    await addHoliday('jwt', holiday)
    await saveDraft('jwt', 'section/1', week)
    await publishTimetable('jwt', 'section/1', 3)
    expect(fetchMock.mock.calls.map(([url, { method, body }]) => [url, method, JSON.parse(body)])).toEqual([
      [DAY, 'PUT', day],
      [`${DAY}/holidays`, 'POST', holiday],
      [`${ONE}/draft`, 'PUT', week],
      [`${ONE}/publish`, 'POST', { version: 3 }],
    ])
  })
})

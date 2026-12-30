import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminApiError } from '../../admin/http.ts'
import {
  addAssessment,
  changeAssessment,
  getAssessment,
  getClassMarks,
  publishAssessment,
  removeAssessment,
  saveMarks,
} from '../classMarksApi.ts'
import { getMyMarks } from '../myMarksApi.ts'

const fetchMock = vi.fn()
const CLASS = '/api/v1/my-classes/class%2F1/assessments'
const ONE = `${CLASS}/test%2F2`

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('{"ok":true}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('marks requests', () => {
  it.each([
    ['the marks of a class', () => getClassMarks('jwt', 'class/1'), 'GET', CLASS],
    ['one test', () => getAssessment('jwt', 'class/1', 'test/2'), 'GET', ONE],
    ['the student’s own marks', () => getMyMarks('jwt'), 'GET', '/api/v1/my-marks'],
    ['a test to remove', () => removeAssessment('jwt', 'class/1', 'test/2', 3), 'DELETE', `${ONE}?version=3`],
  ])('asks for %s with the token and nothing else', async (_what, send, method, url) => {
    expect(await send()).toEqual({ ok: true })
    const [address, options] = fetchMock.mock.calls[0]
    expect([address, options.method, options.body]).toEqual([url, method, undefined])
    expect(options.headers).toEqual({ Authorization: 'Bearer jwt' })
  })

  it('sends details, marks and a publish as entered', async () => {
    const details = { name: 'Test 1', kind: 'test' as const, held_on: '2026-12-10', maximum: 20, pass_mark: null }
    const marks = { version: 2, marks: { s1: 17.5, s2: 'absent' as const, s3: null } }
    await addAssessment('jwt', 'class/1', details)
    await changeAssessment('jwt', 'class/1', 'test/2', { ...details, version: 1 })
    await saveMarks('jwt', 'class/1', 'test/2', marks)
    await publishAssessment('jwt', 'class/1', 'test/2', 3)
    expect(fetchMock.mock.calls.map(([url, { method, body }]) => [url, method, JSON.parse(body)])).toEqual([
      [CLASS, 'POST', details],
      [ONE, 'PATCH', { ...details, version: 1 }],
      [`${ONE}/marks`, 'PATCH', marks],
      [`${ONE}/publish`, 'POST', { version: 3 }],
    ])
  })

  it('reports the server’s own reason and code', async () => {
    const detail = 'Only a Head of Department can change these marks now.'
    const body = JSON.stringify({ detail, error: { code: 'MARKS_LOCKED' } })
    fetchMock.mockResolvedValue(new Response(body, { status: 403, headers: { 'content-type': 'application/json' } }))
    const failure = await publishAssessment('jwt', 'c', 't', 1).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AdminApiError)
    expect(failure).toMatchObject({ status: 403, code: 'MARKS_LOCKED', message: detail })
  })
})

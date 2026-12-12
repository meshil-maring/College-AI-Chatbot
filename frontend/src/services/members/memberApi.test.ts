import { afterEach, expect, it, vi } from 'vitest'
import { getMemberNotices, getOwnProfile } from './memberApi.ts'

afterEach(() => vi.unstubAllGlobals())

it('reads the signed-in member only, and can be cancelled', async () => {
  const fetch = vi.fn(async () => Response.json({}))
  vi.stubGlobal('fetch', fetch)
  const { signal } = new AbortController()
  await getOwnProfile('jwt-1', signal)
  await getMemberNotices('jwt-1', 20, signal)
  const request = { method: 'GET', headers: { Authorization: 'Bearer jwt-1' }, body: undefined, signal }
  expect(fetch.mock.calls).toEqual([
    ['/api/v1/members/me/profile', request],
    ['/api/v1/members/me/notices?limit=20', request],
  ])
})

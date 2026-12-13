/** Publishing gives an FAQ to the AI Assistant. It takes seconds and can fail, and the page never hides that. */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FaqManager from './FaqManager.tsx'
import { clearNavigationQueryCache } from '../../../lib/queryClient.ts'
import * as adminApi from '../../../services/admin/adminApi.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import type { Faq } from '../../../types/admin.ts'

vi.mock('../../../services/admin/adminApi.ts')
vi.mock('../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({ accessToken: 'test-token', user: null, logout: vi.fn() }),
}))

function faq(id: string, changes: Partial<Faq> = {}): Faq {
  return {
    faq_id: id,
    institution_id: 'i1',
    category: 'general',
    question: `Question ${id}?`,
    answer: `Answer ${id}.`,
    display_order: 0,
    is_active: true,
    is_published: false,
    created_at: '',
    updated_at: '',
    ...changes,
  }
}

const published = (id: string) => faq(id, { is_published: true })
const NOT_COPIED = 'The FAQ is saved as a draft, because it could not be added to the AI Assistant.'
const notCopied = () => new AdminApiError(502, NOT_COPIED, undefined, 'RAG_SYNC_FAILED')

/** Opens the page with these FAQs on the server. */
async function openWith(...faqs: Faq[]) {
  vi.mocked(adminApi.listFaqs).mockResolvedValue(faqs)
  const page = render(<FaqManager />)
  await screen.findByText(faqs[0].question)
  return page
}

/** Answers each change of an FAQ when the test says so. */
function slowServer() {
  const waiting = new Map<string, { done: (saved: Faq) => void; fail: (error: Error) => void }>()
  vi.mocked(adminApi.updateFaq).mockImplementation(
    (_token, id) => new Promise((done, fail) => waiting.set(id, { done, fail })),
  )
  return (id: string) => waiting.get(id)!
}

const row = (id: string) => within(screen.getByText(`Question ${id}?`).closest('li')!)
const press = (id: string, name: string) => userEvent.click(row(id).getByRole('button', { name }))

describe('publishing an FAQ', () => {
  it('shows that it is under way, and says it worked only after the server confirms', async () => {
    const answer = slowServer()
    await openWith(faq('a'), faq('b'))
    expect(row('a').getByText('draft')).toBeInTheDocument()
    await press('a', 'Publish')
    expect(adminApi.updateFaq).toHaveBeenCalledWith('test-token', 'a', { is_published: true })
    for (const name of ['Publishing…', 'Edit', 'Delete']) expect(row('a').getByRole('button', { name })).toBeDisabled()
    for (const name of ['Publish', 'Edit', 'Delete']) expect(row('b').getByRole('button', { name })).toBeEnabled()
    expect(row('a').getByText('draft')).toBeInTheDocument()
    expect(screen.queryByText('FAQ published successfully')).not.toBeInTheDocument()

    answer('a').done(published('a'))
    expect(await screen.findByText('FAQ published successfully')).toBeInTheDocument()
    expect(screen.getByText('The AI Assistant can now use it.')).toBeInTheDocument()
    await waitFor(() => expect(row('a').getByRole('button', { name: 'Unpublish' })).toBeEnabled())
    expect(row('a').queryByText('draft')).not.toBeInTheDocument()
    expect(row('b').getByText('draft')).toBeInTheDocument()
  })

  it('is started once by a fast double click', async () => {
    const answer = slowServer()
    await openWith(faq('a'), faq('b'))
    const publish = row('a').getByRole('button', { name: 'Publish' })
    fireEvent.click(publish)
    fireEvent.click(publish)
    await press('b', 'Publish')
    expect(vi.mocked(adminApi.updateFaq).mock.calls.map(([, id]) => id)).toEqual(['a', 'b'])
    answer('a').done(published('a'))
    await userEvent.click(await row('a').findByRole('button', { name: 'Unpublish' }))
    expect(adminApi.updateFaq).toHaveBeenLastCalledWith('test-token', 'a', { is_published: false })
  })

  it('takes a published FAQ back and keeps it in the list as a draft', async () => {
    const answer = slowServer()
    await openWith(published('a'))
    expect(row('a').queryByText('draft')).not.toBeInTheDocument()
    await press('a', 'Unpublish')
    expect(adminApi.updateFaq).toHaveBeenCalledWith('test-token', 'a', { is_published: false })
    expect(row('a').getByRole('button', { name: 'Unpublishing…' })).toBeDisabled()
    answer('a').done(faq('a'))
    expect(await screen.findByText('FAQ unpublished successfully')).toBeInTheDocument()
    expect(screen.getByText('The AI Assistant no longer uses it.')).toBeInTheDocument()
    expect(row('a').getByText('draft')).toBeInTheDocument()
    expect(await row('a').findByRole('button', { name: 'Publish' })).toBeEnabled()
  })

  it.each([
    ['never published', { is_active: true, is_published: false }],
    ['switched off by the old button', { is_active: false, is_published: false }],
    ['published but switched off', { is_active: false, is_published: true }],
  ])('offers to publish an FAQ the assistant does not know: %s', async (_, flags) => {
    vi.mocked(adminApi.updateFaq).mockResolvedValue(published('a'))
    await openWith(faq('a', flags))
    expect(row('a').getByText('draft')).toBeInTheDocument()
    await press('a', 'Publish')
    expect(adminApi.updateFaq).toHaveBeenCalledWith('test-token', 'a', { is_published: true })
  })

  it('says beside the FAQ why it failed, shows its new state, and forgets the reason on the next try', async () => {
    const answer = slowServer()
    await openWith(published('a'), published('b'))
    await press('a', 'Unpublish')
    // Someone else made it a draft meanwhile; only reading the list again shows that.
    vi.mocked(adminApi.listFaqs).mockResolvedValue([faq('a'), published('b')])
    answer('a').fail(new AdminApiError(409, 'The FAQ was changed meanwhile.'))
    expect(await row('a').findByRole('alert')).toHaveTextContent('The FAQ was changed meanwhile.')
    expect(row('a').getByText('draft')).toBeInTheDocument()
    expect(row('b').queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/successfully|was not unpublished/)).not.toBeInTheDocument()

    await press('a', 'Publish')
    expect(row('a').queryByRole('alert')).not.toBeInTheDocument()
    answer('a').done(published('a'))
    expect(await screen.findByText('FAQ published successfully')).toBeInTheDocument()
  })

  it('publishes several at the same time, each with its own progress and its own reason', async () => {
    const answer = slowServer()
    await openWith(faq('a'), faq('b'), faq('c'))
    await press('a', 'Publish')
    await press('b', 'Publish')
    await press('c', 'Publish')
    expect(screen.getAllByRole('button', { name: 'Publishing…' })).toHaveLength(3)
    answer('b').fail(notCopied())
    expect(await row('b').findByRole('alert')).toHaveTextContent(NOT_COPIED)
    expect(screen.getAllByRole('button', { name: 'Publishing…' })).toHaveLength(2)
    answer('c').fail(new AdminApiError(404, 'FAQ not found'))
    expect(await row('c').findByRole('alert')).toHaveTextContent('FAQ not found')
    answer('a').done(published('a'))
    expect(await row('a').findByRole('button', { name: 'Unpublish' })).toBeEnabled()
    expect(row('b').getByRole('alert')).toBeInTheDocument()
    expect(row('a').queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not let an older read of the list hide the result', async () => {
    const answer = slowServer()
    await openWith(faq('a'), faq('b'))
    await press('a', 'Publish')
    await press('b', 'Publish')
    // The failure of B reads the list while A is still a draft; that answer arrives last.
    let arrive: (faqs: Faq[]) => void = () => {}
    vi.mocked(adminApi.listFaqs).mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)))
    answer('b').fail(notCopied())
    await waitFor(() => expect(adminApi.listFaqs).toHaveBeenCalledTimes(2))
    vi.mocked(adminApi.listFaqs).mockResolvedValue([published('a'), faq('b')])
    answer('a').done(published('a'))
    await screen.findByText('FAQ published successfully')
    arrive([faq('a'), faq('b')])
    expect(await row('b').findByRole('alert')).toHaveTextContent(NOT_COPIED)
    expect(row('a').getByRole('button', { name: 'Unpublish' })).toBeInTheDocument()
  })

  it('says so when someone else deleted the FAQ, which leaves the list', async () => {
    const answer = slowServer()
    await openWith(faq('a'), faq('b'))
    await press('a', 'Publish')
    vi.mocked(adminApi.listFaqs).mockResolvedValue([faq('b')])
    answer('a').fail(new AdminApiError(404, 'FAQ not found'))
    expect(await screen.findByText('The FAQ was not published')).toBeInTheDocument()
    expect(screen.getByText('FAQ not found')).toBeInTheDocument()
    expect(screen.queryByText('Question a?')).not.toBeInTheDocument()
  })
})

describe('leaving the page while an FAQ is being published', () => {
  it('still shows the progress after coming back, and then the result', async () => {
    const answer = slowServer()
    const page = await openWith(faq('a'))
    await press('a', 'Publish')
    page.unmount()
    render(<FaqManager />)
    expect(row('a').getByRole('button', { name: 'Publishing…' })).toBeDisabled()
    answer('a').done(published('a'))
    expect(await row('a').findByRole('button', { name: 'Unpublish' })).toBeEnabled()
    expect(adminApi.listFaqs).toHaveBeenCalledTimes(1)
  })

  it('tells how it ended, without details of the server', async () => {
    const answer = slowServer()
    const page = await openWith(faq('a'), faq('b'))
    await press('a', 'Publish')
    await press('b', 'Publish')
    page.unmount()
    answer('a').done(published('a'))
    expect(await screen.findByText('FAQ published successfully')).toBeInTheDocument()
    answer('b').fail(new AdminApiError(502, 'storage timed out'))
    expect(await screen.findByText('The FAQ was not published')).toBeInTheDocument()
    expect(screen.queryByText(/storage timed out/)).not.toBeInTheDocument()
  })

  it('shows the reason only beside the FAQ when the page is open again', async () => {
    const answer = slowServer()
    const page = await openWith(faq('a'))
    await press('a', 'Publish')
    page.unmount()
    render(<FaqManager />)
    answer('a').fail(notCopied())
    expect(await row('a').findByRole('alert')).toHaveTextContent(NOT_COPIED)
    expect(screen.queryByText('The FAQ was not published')).not.toBeInTheDocument()
  })

  it.each(['done', 'fail'] as const)('says nothing to someone who has signed out (%s)', async (end) => {
    const answer = slowServer()
    const page = await openWith(faq('a'))
    await press('a', 'Publish')
    page.unmount()
    clearNavigationQueryCache()
    if (end === 'done') answer('a').done(published('a'))
    else answer('a').fail(notCopied())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByText(/FAQ published|was not published/)).not.toBeInTheDocument()
  })
})

/** A notice is a draft until it is published; only then do students and faculty see it. */
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NoticeManager from './NoticeManager.tsx'
import * as adminApi from '../../../services/admin/adminApi.ts'
import type { Notice } from '../../../types/admin.ts'

vi.mock('../../../services/admin/adminApi.ts')
vi.mock('../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({ accessToken: 'test-token', user: null, logout: vi.fn() }),
}))

function notice(changes: Partial<Notice> = {}): Notice {
  return {
    notice_id: 'n1',
    institution_id: 'i1',
    title: 'Exam dates',
    content: 'Midterms start Monday.',
    category: 'exam',
    priority: 'normal',
    is_active: true,
    is_published: false,
    is_pinned: false,
    published_at: null,
    expires_at: null,
    created_by: null,
    created_at: '',
    updated_at: '',
    ...changes,
  }
}

const published = notice({ is_published: true, published_at: '2026-12-13T09:00:00Z' })

async function openWith(...notices: Notice[]) {
  vi.mocked(adminApi.listNotices).mockResolvedValue(notices)
  render(<NoticeManager />)
  await screen.findByRole('heading', { name: 'Notices' })
}

const row = (title = 'Exam dates') => within(screen.getByText(title).closest('li')!)

describe('NoticeManager', () => {
  it('publishes a draft, and says so only after the server confirms', async () => {
    let confirm: (saved: Notice) => void = () => {}
    vi.mocked(adminApi.updateNotice).mockReturnValue(new Promise((resolve) => (confirm = resolve)))
    await openWith(notice())
    expect(row().getByText('draft')).toBeInTheDocument()
    await userEvent.click(row().getByRole('button', { name: 'Publish' }))
    expect(adminApi.updateNotice).toHaveBeenCalledWith('test-token', 'n1', { is_published: true })
    expect(screen.queryByText('Notice published successfully')).not.toBeInTheDocument()
    expect(row().getByText('draft')).toBeInTheDocument()

    confirm(published)
    expect(await screen.findByText('Notice published successfully')).toBeInTheDocument()
    expect(row().getByRole('button', { name: 'Unpublish' })).toBeInTheDocument()
    expect(row().queryByText('draft')).not.toBeInTheDocument()
  })

  it('takes a published notice back and keeps it in the list as a draft', async () => {
    vi.mocked(adminApi.updateNotice).mockResolvedValue(notice())
    await openWith(published)
    expect(row().queryByText('draft')).not.toBeInTheDocument()
    await userEvent.click(row().getByRole('button', { name: 'Unpublish' }))
    expect(adminApi.updateNotice).toHaveBeenCalledWith('test-token', 'n1', { is_published: false })
    expect(await screen.findByText('Notice unpublished successfully')).toBeInTheDocument()
    expect(row().getByText('draft')).toBeInTheDocument()
    expect(row().getByRole('button', { name: 'Publish' })).toBeInTheDocument()
  })

  it.each([
    ['never published', { is_active: true, is_published: false }],
    ['switched off by the old button', { is_active: false, is_published: false }],
    ['published but switched off', { is_active: false, is_published: true }],
  ])('offers to publish a notice nobody can see: %s', async (_, flags) => {
    vi.mocked(adminApi.updateNotice).mockResolvedValue(published)
    await openWith(notice(flags))
    expect(row().getByText('draft')).toBeInTheDocument()
    await userEvent.click(row().getByRole('button', { name: 'Publish' }))
    expect(adminApi.updateNotice).toHaveBeenCalledWith('test-token', 'n1', { is_published: true })
  })

  it('says why publishing failed, and forgets it once it works', async () => {
    vi.mocked(adminApi.updateNotice).mockRejectedValueOnce(new Error('Notice not found')).mockResolvedValue(published)
    await openWith(notice())
    await userEvent.click(row().getByRole('button', { name: 'Publish' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Notice not found')
    expect(screen.queryByText('Notice published successfully')).not.toBeInTheDocument()
    expect(row().getByText('draft')).toBeInTheDocument()

    await userEvent.click(row().getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(row().getByRole('button', { name: 'Unpublish' })).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('saves a new notice as a draft, in a category the database accepts', async () => {
    vi.mocked(adminApi.createNotice).mockResolvedValue(notice({ title: 'Founders day', category: 'holiday' }))
    await openWith()
    expect(screen.getByText('No notices yet.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add Notice' }))
    await userEvent.type(screen.getByLabelText('Title'), ' Founders day ')
    await userEvent.type(screen.getByLabelText('Content'), 'The college is closed.')
    const category = screen.getByLabelText('Category')
    expect(category).toHaveValue('general')
    expect(
      within(category)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['General', 'Academic', 'Event', 'Holiday', 'Exam', 'Other'])
    await userEvent.selectOptions(category, 'Holiday')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(adminApi.createNotice).toHaveBeenCalledWith('test-token', {
      title: 'Founders day',
      content: 'The college is closed.',
      category: 'holiday',
      priority: 'normal',
    })
    expect(await screen.findByText('Notice created successfully')).toBeInTheDocument()
    expect(row('Founders day').getByText('draft')).toBeInTheDocument()
    expect(row('Founders day').getByRole('button', { name: 'Publish' })).toBeInTheDocument()
  })

  it('shows the text of the notice that was chosen last', async () => {
    await openWith(published, notice({ notice_id: 'n2', title: 'Founders day', content: 'The college is closed.' }))
    await userEvent.click(row().getByRole('button', { name: 'Edit' }))
    await userEvent.click(row('Founders day').getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Title')).toHaveValue('Founders day')
    expect(screen.getByLabelText('Content')).toHaveValue('The college is closed.')
  })

  it('keeps the category and the publication when a notice is edited', async () => {
    vi.mocked(adminApi.updateNotice).mockResolvedValue({ ...published, title: 'New exam dates' })
    await openWith(published)
    await userEvent.click(row().getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Category')).toHaveValue('exam')
    await userEvent.clear(screen.getByLabelText('Title'))
    await userEvent.type(screen.getByLabelText('Title'), 'New exam dates')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(adminApi.updateNotice).toHaveBeenCalledWith('test-token', 'n1', {
      title: 'New exam dates',
      content: 'Midterms start Monday.',
      category: 'exam',
      priority: 'normal',
    })
    expect(await screen.findByText('Notice updated successfully')).toBeInTheDocument()
    expect(row('New exam dates').getByRole('button', { name: 'Unpublish' })).toBeInTheDocument()
  })
})

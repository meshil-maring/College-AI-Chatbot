/** Writing and editing FAQs. FaqPublishing.test.tsx covers giving them to the AI Assistant. */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FaqManager from './FaqManager.tsx'
import * as adminApi from '../../../services/admin/adminApi.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import type { Faq } from '../../../types/admin.ts'

vi.mock('../../../services/admin/adminApi.ts')
vi.mock('../../auth/session/AuthProvider.tsx', () => ({
  useAuth: () => ({ accessToken: 'test-token', user: null, logout: vi.fn() }),
}))

const deadline: Faq = {
  faq_id: 'f1',
  institution_id: 'i1',
  category: 'exams',
  question: 'What is the deadline?',
  answer: 'June 30.',
  display_order: 0,
  is_active: true,
  is_published: true,
  created_at: '',
  updated_at: '',
}
const library: Faq = { ...deadline, faq_id: 'f2', question: 'When does the library open?', answer: 'At eight.' }

async function openWith(...faqs: Faq[]) {
  vi.mocked(adminApi.listFaqs).mockResolvedValue(faqs)
  const page = render(<FaqManager />)
  await screen.findByRole('heading', { name: 'FAQs' })
  return page
}

const button = (name: string) => screen.getByRole('button', { name })
const row = (question: string) => within(screen.getByText(question).closest('li')!)
const edit = (question: string) => userEvent.click(row(question).getByRole('button', { name: 'Edit' }))

async function retype(label: string, text: string) {
  await userEvent.clear(screen.getByLabelText(label))
  await userEvent.type(screen.getByLabelText(label), text)
}

describe('the list', () => {
  it('shows that it is loading', () => {
    vi.mocked(adminApi.listFaqs).mockReturnValue(new Promise(() => {}))
    render(<FaqManager />)
    expect(screen.getByText('Loading FAQs…')).toBeInTheDocument()
  })

  it('says that there are no FAQs yet', async () => {
    await openWith()
    expect(screen.getByText('No FAQs yet.')).toBeInTheDocument()
  })

  it('lists the FAQs', async () => {
    await openWith(deadline, library)
    expect(row('What is the deadline?').getByText('June 30.')).toBeInTheDocument()
    expect(row('When does the library open?').getByText('At eight.')).toBeInTheDocument()
  })

  it('says why it could not be read, and not that there are none', async () => {
    vi.mocked(adminApi.listFaqs).mockRejectedValue(new Error('The server did not answer.'))
    render(<FaqManager />)
    expect(await screen.findByRole('alert')).toHaveTextContent('The server did not answer.')
    expect(screen.queryByText('No FAQs yet.')).not.toBeInTheDocument()

    // A new FAQ is not shown as the only one: the list is read again.
    vi.mocked(adminApi.createFaq).mockResolvedValue(library)
    vi.mocked(adminApi.listFaqs).mockResolvedValue([deadline, library])
    await userEvent.click(button('Add FAQ'))
    await userEvent.type(screen.getByLabelText('Question'), library.question)
    await userEvent.type(screen.getByLabelText('Answer'), library.answer)
    await userEvent.click(button('Save'))
    expect(await screen.findByText('What is the deadline?')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('is kept when returning to the page, including a change made before leaving', async () => {
    vi.mocked(adminApi.updateFaq).mockResolvedValue({ ...deadline, is_published: false })
    const page = await openWith(deadline)
    await userEvent.click(button('Unpublish'))
    await screen.findByRole('button', { name: 'Publish' })
    page.unmount()

    // Navigating back: no loading state, no second request, and the change is kept.
    render(<FaqManager />)
    expect(screen.queryByText('Loading FAQs…')).toBeNull()
    expect(button('Publish')).toBeInTheDocument()
    expect(adminApi.listFaqs).toHaveBeenCalledTimes(1)
  })
})

describe('a new FAQ', () => {
  it('is saved as a draft', async () => {
    vi.mocked(adminApi.createFaq).mockResolvedValue({ ...library, is_published: false })
    await openWith(deadline)
    await userEvent.click(button('Add FAQ'))
    expect(screen.getByRole('heading', { name: 'New FAQ' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Question'), ' When does the library open? ')
    await userEvent.type(screen.getByLabelText('Answer'), 'At eight.')
    await userEvent.click(button('Save'))
    expect(adminApi.createFaq).toHaveBeenCalledWith('test-token', {
      question: 'When does the library open?',
      answer: 'At eight.',
      category: 'general',
    })
    expect(await screen.findByText('FAQ created successfully')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'New FAQ' })).not.toBeInTheDocument()
    expect(row('When does the library open?').getByText('draft')).toBeInTheDocument()
    expect(row('What is the deadline?').queryByText('draft')).not.toBeInTheDocument()
  })

  it('is created once by a fast double click', async () => {
    vi.mocked(adminApi.createFaq).mockResolvedValue(library)
    await openWith(deadline)
    await userEvent.click(button('Add FAQ'))
    await retype('Question', library.question)
    await retype('Answer', library.answer)
    const save = button('Save')
    fireEvent.click(save)
    fireEvent.click(save)
    expect(await screen.findByText('FAQ created successfully')).toBeInTheDocument()
    expect(adminApi.createFaq).toHaveBeenCalledTimes(1)
  })

  it('needs a question and an answer', async () => {
    await openWith()
    await userEvent.click(button('Add FAQ'))
    await userEvent.type(screen.getByLabelText('Question'), 'Is it open?')
    await userEvent.type(screen.getByLabelText('Answer'), '   ')
    await userEvent.click(button('Save'))
    expect(screen.getByRole('alert')).toHaveTextContent('Question and answer are required.')
    expect(adminApi.createFaq).not.toHaveBeenCalled()
  })

  it('stays in the form with the reason when saving fails, and the next form starts clean', async () => {
    vi.mocked(adminApi.createFaq).mockRejectedValue(new Error('Server error'))
    await openWith()
    await userEvent.click(button('Add FAQ'))
    await userEvent.type(screen.getByLabelText('Question'), 'Q')
    await userEvent.type(screen.getByLabelText('Answer'), 'A')
    await userEvent.click(button('Save'))
    expect(await screen.findByText('Server error')).toBeInTheDocument()
    expect(screen.getByLabelText('Question')).toHaveValue('Q')
    expect(screen.queryByText('FAQ created successfully')).not.toBeInTheDocument()

    await userEvent.click(button('Cancel'))
    await userEvent.click(button('Add FAQ'))
    expect(screen.queryByText('Server error')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Question')).toHaveValue('')
  })
})

describe('editing an FAQ', () => {
  it('changes its text and not whether it is published', async () => {
    vi.mocked(adminApi.updateFaq).mockResolvedValue({ ...deadline, answer: 'July 15.' })
    await openWith(deadline)
    await edit('What is the deadline?')
    await retype('Answer', 'July 15.')
    await userEvent.click(button('Save'))
    expect(adminApi.updateFaq).toHaveBeenCalledWith('test-token', 'f1', {
      question: 'What is the deadline?',
      answer: 'July 15.',
      category: 'exams',
    })
    expect(await screen.findByText('FAQ updated successfully')).toBeInTheDocument()
    expect(row('What is the deadline?').getByText('July 15.')).toBeInTheDocument()
    expect(button('Unpublish')).toBeInTheDocument()
  })

  it('shows the text of the FAQ that was chosen last', async () => {
    await openWith(deadline, library)
    await edit('What is the deadline?')
    await edit('When does the library open?')
    expect(screen.getByLabelText('Question')).toHaveValue('When does the library open?')
    expect(screen.getByLabelText('Answer')).toHaveValue('At eight.')
  })

  it('keeps the form until it is saved, which takes seconds for a published FAQ', async () => {
    let confirm: (saved: Faq) => void = () => {}
    vi.mocked(adminApi.updateFaq).mockReturnValue(new Promise((resolve) => (confirm = resolve)))
    await openWith(deadline, library)
    await edit('What is the deadline?')
    await userEvent.click(button('Save'))
    for (const name of ['Saving…', 'Cancel', 'Add FAQ']) expect(button(name)).toBeDisabled()
    for (const name of ['Unpublish', 'Edit', 'Delete'])
      expect(row('What is the deadline?').getByRole('button', { name })).toBeDisabled()
    // Another FAQ can still be unpublished or deleted, but not edited: there is one form.
    const other = row('When does the library open?')
    expect(other.getByRole('button', { name: 'Edit' })).toBeDisabled()
    for (const name of ['Unpublish', 'Delete']) expect(other.getByRole('button', { name })).toBeEnabled()
    confirm(deadline)
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Edit FAQ' })).not.toBeInTheDocument())
    expect(button('Add FAQ')).toBeEnabled()
  })

  it('shows that a published FAQ became a draft when the assistant could not get the new text', async () => {
    const reason = 'The FAQ is saved as a draft, because it could not be added to the AI Assistant.'
    vi.mocked(adminApi.updateFaq).mockRejectedValue(new AdminApiError(502, reason))
    await openWith(deadline)
    await edit('What is the deadline?')
    await retype('Answer', 'July 15.')
    vi.mocked(adminApi.listFaqs).mockResolvedValue([{ ...deadline, answer: 'July 15.', is_published: false }])
    await userEvent.click(button('Save'))
    expect(await screen.findByRole('alert')).toHaveTextContent(reason)
    expect(screen.getByLabelText('Answer')).toHaveValue('July 15.')
    expect(row('What is the deadline?').getByText('draft')).toBeInTheDocument()
    expect(screen.queryByText('FAQ updated successfully')).not.toBeInTheDocument()
  })

  it.each([
    ['FAQ updated successfully', () => Promise.resolve(deadline)],
    ['There was a problem saving the FAQ', () => Promise.reject(new AdminApiError(502, 'no'))],
  ])('tells someone who left the page meanwhile: %s', async (message, end) => {
    let go: () => void = () => {}
    vi.mocked(adminApi.updateFaq).mockReturnValue(new Promise<void>((resolve) => (go = resolve)).then(end))
    const page = await openWith(deadline)
    await edit('What is the deadline?')
    await userEvent.click(button('Save'))
    page.unmount()
    go()
    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})

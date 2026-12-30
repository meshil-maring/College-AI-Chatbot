import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classMarksApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { AssessmentRecord, ClassMarksOverview } from '../../../../types/faculty/classMarks.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import NewAssessmentPage from '../details/NewAssessmentPage.tsx'
import AssessmentPage from '../entry/AssessmentPage.tsx'
import { ASSESSMENT, assessed, overview, published, record, saved, SOURCE, TODAY } from './fixtures.ts'

vi.mock('../../../../services/academics/classMarksApi.ts')

const readClass = vi.mocked(api.getClassMarks)
const read = vi.mocked(api.getAssessment)
const add = vi.mocked(api.addAssessment)
const change = vi.mocked(api.changeAssessment)
const remove = vi.mocked(api.removeAssessment)
const MARKS = `/faculty/classes/${OFFERING}/marks`

const type = async (label: string, text: string) => {
  await userEvent.clear(screen.getByLabelText(label))
  if (text) await userEvent.type(screen.getByLabelText(label), text)
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  add.mockResolvedValue(saved({ version: 1 }))
  change.mockResolvedValue(saved())
  remove.mockResolvedValue(saved())
})

describe('adding a test', () => {
  async function open(data: ClassMarksOverview = overview()) {
    readClass.mockResolvedValue(data)
    window.history.replaceState(null, '', `${MARKS}/new`)
    render(<NewAssessmentPage source={SOURCE} offeringId={OFFERING} />)
    await screen.findByText(/Programming \(CS101\)/)
  }

  it('saves what is typed, then opens it to enter the marks', async () => {
    await open()
    expect(screen.getByLabelText('Day')).toHaveValue(TODAY)
    await type('Name', ' Unit 2 homework ')
    await userEvent.selectOptions(screen.getByLabelText('Kind'), 'Assignment')
    await type('Maximum marks', '25')
    const pages = window.history.length
    await press('Save and enter marks')
    expect(add).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, {
      name: 'Unit 2 homework',
      kind: 'assignment',
      held_on: TODAY,
      maximum: 25,
      pass_mark: null,
    })
    await waitFor(() => expect(window.location.pathname).toBe(`${MARKS}/${ASSESSMENT}`))
    expect(window.history.length).toBe(pages)
    expect(screen.getByText('Saved as a draft')).toBeInTheDocument()
  })

  it('points out what is wrong, in the field, before sending anything', async () => {
    await open()
    await press('Save and enter marks')
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(/Enter a name/)
    await type('Name', 'Test 3')
    await type('Maximum marks', '20')
    await type('Pass mark (optional)', '21')
    await press('Save and enter marks')
    expect(screen.getByLabelText('Pass mark (optional)')).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a pass mark above 0 and up to 20')
    expect(add).not.toHaveBeenCalled()
  })

  it('keeps what is typed when the server refuses it', async () => {
    await open()
    add.mockRejectedValue(new AdminApiError(409, 'This class already has one called "Test 1".'))
    await type('Name', 'Test 1')
    await type('Maximum marks', '20')
    await press('Save and enter marks')
    expect(await screen.findByRole('alert')).toHaveTextContent('already has one called "Test 1"')
    expect(screen.getByLabelText('Name')).toHaveValue('Test 1')
    expect(window.location.pathname).toBe(`${MARKS}/new`)
  })

  it('shows no form to someone who does not teach the class, or before the term', async () => {
    await open(overview({ is_teacher: false, is_head: true }))
    expect(screen.getByText(/Only the subject teacher adds and publishes them/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
  })

  it('shows no form before the first day of the term', async () => {
    await open(overview({ held_from: '2027-01-10' }))
    expect(screen.getByText(/^You can add one from the first day of the term/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
  })
})

describe('changing or removing a test', () => {
  async function open(data: AssessmentRecord = record()) {
    read.mockResolvedValue(data)
    window.history.replaceState(null, '', `${MARKS}/${ASSESSMENT}`)
    render(<AssessmentPage source={SOURCE} offeringId={OFFERING} assessmentId={ASSESSMENT} />)
    await screen.findByRole('heading', { level: 1, name: 'Test 1' })
  }

  it('sends the new details with the version they were read at, and shows them', async () => {
    await open()
    await press('Change details')
    expect(screen.getByLabelText('Maximum marks')).toHaveValue('20')
    await type('Name', 'Class test 1')
    await type('Pass mark (optional)', '')
    read.mockResolvedValue(record({ name: 'Class test 1', pass_mark: null, version: 2 }))
    await press('Save details')
    const details = { name: 'Class test 1', kind: 'test', held_on: '2026-12-10', maximum: 20, pass_mark: null }
    expect(change).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, { ...details, version: 1 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Class test 1' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Change details' })).toBeInTheDocument()
  })

  it('does not lower the maximum below a mark already given, and can be left alone', async () => {
    await open(record({ students: [assessed('Asha Rao', 17.5), assessed('Bina Das', 'absent')] }))
    await press('Change details')
    await type('Maximum marks', '17')
    await press('Save details')
    expect(screen.getByRole('alert')).toHaveTextContent('A student already has 17.5.')
    await press('Cancel')
    expect(screen.queryByLabelText('Maximum marks')).not.toBeInTheDocument()
    expect(change).not.toHaveBeenCalled()
  })

  it('removes it only after asking, then goes back to the marks', async () => {
    await open(published())
    await press('Remove')
    const dialog = screen.getByRole('dialog', { name: 'Remove Test 1?' })
    expect(dialog).toHaveAccessibleDescription(/Students stop seeing it, and it no longer counts in their total/)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }))
    expect(remove).not.toHaveBeenCalled()
    await press('Remove')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    expect(remove).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, 3)
    await waitFor(() => expect(window.location.pathname).toBe(MARKS))
  })

  it('stays with the reason when it cannot be removed', async () => {
    await open()
    remove.mockRejectedValue(new AdminApiError(409, 'Someone else changed these marks. Check them and try again.'))
    await press('Remove')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Someone else changed')
    expect(window.location.pathname).toBe(`${MARKS}/${ASSESSMENT}`)
  })
})

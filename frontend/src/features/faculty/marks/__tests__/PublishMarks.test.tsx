import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classMarksApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import { dropEntries } from '../entry/useEntries.ts'
import { ASSESSMENT, assessed, correction, published, READS_ONLY, record, saved, SOURCE } from './fixtures.ts'
import { absentOf, confirmPublish, enter, markOf, openMarks, press } from './marksPage.tsx'

vi.mock('../../../../services/academics/classMarksApi.ts')

const read = vi.mocked(api.getAssessment)
const save = vi.mocked(api.saveMarks)
const publish = vi.mocked(api.publishAssessment)
const marked = [assessed('Asha Rao', 17.5), assessed('Bina Das', 'absent')]

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  dropEntries(SOURCE.scope, ASSESSMENT)
  save.mockResolvedValue(saved())
  publish.mockResolvedValue(saved({ version: 3 }))
})

describe('publishing marks', () => {
  it('asks first, saves what is typed, then publishes that', async () => {
    await openMarks()
    await enter('Asha Rao', '17.5')
    await userEvent.click(absentOf('Bina Das'))
    await press('Publish marks')
    const dialog = screen.getByRole('dialog', { name: 'Publish these marks?' })
    expect(dialog).toHaveAccessibleDescription(
      '2 students see their mark in Test 1 at once, 1 of them as absent. It cannot become a draft again, but you can correct marks for 7 days.',
    )
    expect(save).not.toHaveBeenCalled()
    read.mockResolvedValue(published())
    await confirmPublish()
    expect(save).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, {
      version: 1,
      marks: { 'student-asha': 17.5, 'student-bina': 'absent' },
    })
    expect(publish).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, 2)
    expect(await screen.findByText('Marks published')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Save corrections' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish marks' })).not.toBeInTheDocument()
  })

  it('publishes a saved draft as it is, or not at all', async () => {
    await openMarks(record({ version: 5, students: marked }))
    await press('Publish marks')
    await press('Not yet')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(publish).not.toHaveBeenCalled()
    await press('Publish marks')
    await confirmPublish()
    expect(save).not.toHaveBeenCalled()
    expect(publish).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, 5)
  })

  it('needs a mark or an absence for everyone who was in the class, and goes to the first without', async () => {
    const later = assessed('Late Lal', null, { joined_on: '2026-12-11' })
    await openMarks(record({ students: [assessed('Asha Rao', null), assessed('Bina Das', null), later] }))
    await enter('Asha Rao', '12')
    await press('Publish marks')
    expect(screen.getByRole('alert')).toHaveTextContent('Bina Das still needs a mark.')
    expect(markOf('Bina Das')).toHaveFocus()
    expect(markOf('Bina Das')).toHaveAccessibleDescription(/Needs a mark/)
    expect(markOf('Late Lal')).not.toHaveAccessibleDescription(/Needs a mark/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await enter('Bina Das', '9')
    await press('Publish marks')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('has nothing to publish when only later joiners are listed', async () => {
    await openMarks(record({ students: [assessed('Late Lal', null, { joined_on: '2026-12-11' })] }))
    await press('Publish marks')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a mark first.')
  })

  it('can be tried again after the marks were saved but not published', async () => {
    publish.mockRejectedValueOnce(new AdminApiError(503, 'The service is not available. Try again.'))
    save.mockResolvedValueOnce(saved({ version: 2 })).mockResolvedValueOnce(saved({ version: 2 }))
    await openMarks(record({ students: [assessed('Asha Rao', null)] }))
    await enter('Asha Rao', '12')
    await press('Publish marks')
    await confirmPublish()
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Try again')
    await confirmPublish()
    expect(save.mock.calls.map((call) => call[3].version)).toEqual([1, 2])
    expect(publish.mock.calls.map((call) => call[3])).toEqual([2, 2])
  })

  it('stops asking when someone else published it first, and says so', async () => {
    await openMarks(record({ students: marked }))
    publish.mockRejectedValue(new AdminApiError(409, 'These marks are already published.'))
    read.mockResolvedValue(published())
    await press('Publish marks')
    await confirmPublish()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('alert')).toHaveTextContent('These marks are already published.')
  })
})

describe('correcting published marks', () => {
  it('sends the correction and lists it', async () => {
    await openMarks(published())
    expect(screen.getByText(/^You can correct these marks until .*18.*2026/)).toBeInTheDocument()
    await enter('Asha Rao', '18')
    expect(markOf('Asha Rao')).toHaveAccessibleDescription(/Was 17\.5/)
    await userEvent.click(absentOf('Bina Das'))
    await press('Save corrections')
    expect(screen.getByRole('alert')).toHaveTextContent('Bina Das still needs a mark.')
    expect(save).not.toHaveBeenCalled()
    await enter('Bina Das', '10')
    expect(markOf('Bina Das')).toHaveAccessibleDescription(/Was absent/)
    read.mockResolvedValue(published({ version: 4, changes: [correction({ mark_before: 17.5, mark_after: 18 })] }))
    await press('Save corrections')
    expect(save).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, {
      version: 3,
      marks: { 'student-asha': 18, 'student-bina': 10 },
    })
    expect(await screen.findByText('Marks corrected')).toBeInTheDocument()
    const corrections = within(await screen.findByRole('region', { name: 'Corrections' }))
    expect(corrections.getByRole('listitem')).toHaveTextContent(
      /Asha RaoTina Teacher \(subject teacher\), .*2026.*17\.5changed to18/,
    )
  })

  it('only shows them to someone who may not change them', async () => {
    const students = [
      assessed('Asha Rao', 7, { is_below_pass: true }),
      assessed('Bina Das', 'absent', { in_class: false }),
    ]
    await openMarks(published({ ...READS_ONLY, students, changes: [correction()] }))
    const rows = within(screen.getByRole('region', { name: 'Marks of each student' }))
      .getAllByRole('row')
      .slice(1)
    expect(rows[0]).toHaveTextContent(/Asha Rao.*REG-ASHA.*7.*Below pass mark/)
    expect(rows[1]).toHaveTextContent(/Bina Das.*No longer in this class.*Absent/)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save|publish|remove|change/i })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Corrections' })).toBeInTheDocument()
  })

  it('says so when nobody has registered yet', async () => {
    await openMarks(record({ students: [] }))
    expect(screen.getByText(/^Nobody has registered for this subject yet\. Students appear here/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish marks' })).not.toBeInTheDocument()
  })
})

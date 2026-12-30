import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classMarksApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { MarksSaved } from '../../../../types/faculty/classMarks.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import { dropEntries } from '../entry/useEntries.ts'
import { ASSESSMENT, assessed, record, saved, SOURCE } from './fixtures.ts'
import { absentOf, enter, markOf, openMarks, press } from './marksPage.tsx'

vi.mock('../../../../services/academics/classMarksApi.ts')

const read = vi.mocked(api.getAssessment)
const save = vi.mocked(api.saveMarks)
const KEPT = 'Your unsaved marks were kept.'
const unsaved = () => {
  const leaving = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(leaving)
  return leaving.defaultPrevented
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  dropEntries(SOURCE.scope, ASSESSMENT)
  save.mockResolvedValue(saved())
})

describe('entering marks', () => {
  it('saves a half-filled draft with only the marks that changed', async () => {
    await openMarks(record({ students: ['Asha Rao', 'Bina Das', 'Dev Roy'].map((name) => assessed(name, null)) }))
    expect(read).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, expect.any(AbortSignal))
    expect(screen.getByText('Draft, not shown to students')).toBeInTheDocument()
    expect(unsaved()).toBe(false)
    await enter('Asha Rao', '17.5')
    await userEvent.click(absentOf('Bina Das'))
    expect(screen.getByText('2 of 3 with a mark · 2 changes to save')).toBeInTheDocument()
    expect(unsaved()).toBe(true)
    read.mockResolvedValue(
      record({
        version: 2,
        students: [assessed('Asha Rao', 17.5), assessed('Bina Das', 'absent'), assessed('Dev Roy', null)],
      }),
    )
    await press('Save draft')
    expect(save).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, ASSESSMENT, {
      version: 1,
      marks: { 'student-asha': 17.5, 'student-bina': 'absent' },
    })
    expect(await screen.findByText('Draft saved')).toBeInTheDocument()
    expect(await screen.findByText('2 of 3 with a mark · No changes to save')).toBeInTheDocument()
    expect(markOf('Asha Rao')).toHaveValue('17.5')
    expect(absentOf('Bina Das')).toBeChecked()
    expect(unsaved()).toBe(false)
  })

  it('lets a mark end an absence, and an absence end a mark', async () => {
    await openMarks()
    await userEvent.click(absentOf('Asha Rao'))
    expect(markOf('Asha Rao')).toHaveValue('')
    await enter('Asha Rao', '9')
    expect(absentOf('Asha Rao')).not.toBeChecked()
    await userEvent.click(absentOf('Asha Rao'))
    expect(markOf('Asha Rao')).toHaveValue('')
    await userEvent.click(absentOf('Asha Rao'))
    expect(screen.getByText('0 of 2 with a mark · No changes to save')).toBeInTheDocument()
  })

  it('goes to the next student with Enter, and back with Shift and Enter', async () => {
    await openMarks()
    await userEvent.type(markOf('Asha Rao'), '12{Enter}')
    expect(markOf('Bina Das')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(markOf('Bina Das')).toHaveFocus()
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}')
    expect(markOf('Asha Rao')).toHaveFocus()
    expect(save).not.toHaveBeenCalled()
  })

  it('says at once when a mark is too high or below the pass mark, and does not send a wrong one', async () => {
    await openMarks()
    await enter('Asha Rao', '7.5')
    expect(markOf('Asha Rao')).toHaveAccessibleDescription(/Below the pass mark/)
    await enter('Bina Das', '21')
    expect(markOf('Bina Das')).toBeInvalid()
    expect(markOf('Bina Das')).toHaveAccessibleDescription(/Enter a mark from 0 to 20/)
    await userEvent.type(screen.getByRole('searchbox'), 'asha')
    await press('Save draft')
    expect(screen.getByRole('alert')).toHaveTextContent('Bina Das needs a mark from 0 to 20.')
    expect(markOf('Bina Das')).toHaveFocus()
    expect(save).not.toHaveBeenCalled()
  })

  it('has nothing to save until something changes', async () => {
    await openMarks(record({ students: [assessed('Asha Rao', 12)] }))
    await enter('Asha Rao', '12.0')
    await press('Save draft')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a mark first.')
    expect(save).not.toHaveBeenCalled()
  })

  it('takes a draft mark back', async () => {
    await openMarks(record({ students: [assessed('Asha Rao', 12)] }))
    await enter('Asha Rao', '')
    expect(markOf('Asha Rao')).toHaveAccessibleDescription(/Was 12/)
    await press('Save draft')
    expect(save.mock.calls[0][3]).toEqual({ version: 1, marks: { 'student-asha': null } })
  })
})

describe('marks not saved yet', () => {
  it('keeps them when the page is left, until they are discarded', async () => {
    const { unmount } = await openMarks()
    await enter('Asha Rao', '15')
    unmount()
    await openMarks()
    expect(screen.getByText(KEPT)).toBeInTheDocument()
    expect(markOf('Asha Rao')).toHaveValue('15')
    await press('Discard them')
    expect(markOf('Asha Rao')).toHaveValue('')
    expect(screen.queryByText(KEPT)).not.toBeInTheDocument()
  })

  it('never shows them to someone else who signs in here', async () => {
    const { unmount } = await openMarks()
    await enter('Asha Rao', '15')
    unmount()
    const other = await openMarks(record(), { ...SOURCE, scope: 'scope-2' })
    expect(markOf('Asha Rao')).toHaveValue('')
    other.unmount()
    await openMarks()
    expect(markOf('Asha Rao')).toHaveValue('')
  })

  it('forgets them when they are saved after the page was left', async () => {
    let answer!: (value: MarksSaved) => void
    save.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { unmount } = await openMarks()
    await enter('Asha Rao', '15')
    await press('Save draft')
    expect(markOf('Asha Rao')).toBeDisabled()
    unmount()
    await act(async () => answer(saved()))
    await openMarks(record({ version: 2, students: [assessed('Asha Rao', 15)] }))
    expect(screen.queryByText(KEPT)).not.toBeInTheDocument()
    expect(screen.getByText('1 of 1 with a mark · No changes to save')).toBeInTheDocument()
  })

  it('reads the marks again after someone else changed them, and keeps what is typed', async () => {
    save.mockRejectedValueOnce(new AdminApiError(409, 'Someone else changed these marks. Check them and try again.'))
    await openMarks()
    await enter('Asha Rao', '15')
    read.mockResolvedValue(record({ version: 4, students: [assessed('Asha Rao', 14), assessed('Bina Das', 11)] }))
    await press('Save draft')
    expect(await screen.findByRole('alert')).toHaveTextContent('Someone else changed these marks')
    await waitFor(() => expect(markOf('Bina Das')).toHaveValue('11'))
    expect(markOf('Asha Rao')).toHaveValue('15')
    expect(markOf('Asha Rao')).toHaveAccessibleDescription(/Was 14/)
    await press('Save draft')
    expect(save.mock.calls[1][3]).toEqual({ version: 4, marks: { 'student-asha': 15 } })
  })
})

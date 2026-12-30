import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import * as api from '../../../services/academics/classTimetablesApi.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import { clash, entry, saved, SECTION, sheet, signInAgain, SUBJECTS, timetable } from './fixtures.ts'
import { addClass, bar, dialog, openSheet, press, pressIn } from './sectionPage.tsx'

vi.mock('../../../services/academics/classTimetablesApi.ts')

const read = vi.mocked(api.getSectionTimetable)
const save = vi.mocked(api.saveDraft)
const LAB = entry(1, 'p1', 'prog', 'Lab 1')
const changed = () => new AdminApiError(409, 'Someone else changed this after you opened it.')

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  signInAgain()
  save.mockResolvedValue(saved(1))
})

describe('making a draft', () => {
  it('fills the week and saves all of it at once', async () => {
    await openSheet()
    expect(bar()).toHaveTextContent('0 classes a week · Nothing to save yet')
    await addClass('Monday, Period 1', 'Programming (PROG)', ' Lab 1 ')
    await addClass('Tuesday, Period 3', 'Calculus (CALC)')
    expect(bar()).toHaveTextContent('2 classes a week · Not saved yet')
    expect(save).not.toHaveBeenCalled()
    read.mockResolvedValue(sheet([timetable({ starts_on: '2026-12-16', entries: [LAB, entry(2, 'p3', 'calc')] })]))
    await press('Save draft')
    expect(save).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, {
      version: 0,
      starts_on: '2026-12-16',
      entries: [LAB, entry(2, 'p3', 'calc')],
    })
    await waitFor(() => expect(bar()).toHaveTextContent('2 classes a week · Saved as a draft'))
    await press('Save draft')
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing has changed since the last save.')
    expect(save).toHaveBeenCalledOnce()
  })

  it('says how often each subject stands in the week, and who teaches it', async () => {
    await openSheet(sheet([timetable({ entries: [LAB, entry(1, 'p2', 'prog', 'Lab 1')] })]))
    const rows = within(screen.getByRole('region', { name: 'Table of subjects in the week' })).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('ProgrammingPROGProgramming Teacher2 classes a week')
    expect(rows[2]).toHaveTextContent('CalculusCALCTeacher not assigned yetNo class yet')
    expect(rows[3]).toHaveTextContent('ART · Optional subject')
  })

  it('has nothing to save while the week is empty', async () => {
    await openSheet()
    await press('Save draft')
    expect(screen.getByRole('alert')).toHaveTextContent('Add a class first.')
    await press('Publish')
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one class first.')
    expect(screen.queryByRole('button', { name: 'Discard' })).not.toBeInTheDocument()
  })

  it('needs a start day in the term, and goes to it', async () => {
    await openSheet(sheet([timetable({ starts_on: '2026-12-10' })]))
    await addClass('Monday, Period 2', 'Calculus (CALC)')
    await press('Save draft')
    expect(screen.getByRole('alert')).toHaveTextContent(/^Choose a start day from .*16.*2026 to .*29.*2027\.$/)
    expect(screen.getByLabelText('Start day')).toHaveFocus()
    expect(save).not.toHaveBeenCalled()
  })

  it('points out a subject the section no longer has, before saving', async () => {
    const subjects = SUBJECTS.map((item) =>
      item.academic_offering_id === 'prog' ? { ...item, is_active: false } : item,
    )
    await openSheet(sheet([timetable()], { subjects }))
    expect(screen.getByRole('button', { name: /^Monday, Period 1/ })).toHaveTextContent('No longer available')
    await addClass('Monday, Period 2', 'Calculus (CALC)')
    await press('Save draft')
    expect(screen.getByRole('alert')).toHaveTextContent('Monday, Period 1: Programming is no longer available.')
    await press(/^Monday, Period 1/)
    await pressIn('Done')
    expect(dialog().getByRole('alert')).toHaveTextContent('This section no longer has this subject.')
  })

  it('keeps the week when the page is left, until it is saved or discarded', async () => {
    const view = await openSheet()
    await addClass('Monday, Period 1', 'Programming (PROG)')
    view.unmount()
    await openSheet()
    expect(screen.getByText('Your unsaved changes were kept.')).toBeInTheDocument()
    expect(bar()).toHaveTextContent('1 class a week · Not saved yet')
    await press('Discard them')
    expect(bar()).toHaveTextContent('0 classes a week')
  })

  it('discards a saved draft after asking', async () => {
    vi.mocked(api.removeTimetable).mockResolvedValue(saved(2))
    await openSheet(sheet([timetable()]))
    await press('Discard')
    expect(dialog('Discard this draft?').getByText(/Its one class is lost\./)).toBeInTheDocument()
    await pressIn('Keep it')
    expect(api.removeTimetable).not.toHaveBeenCalled()
    await press('Discard')
    read.mockResolvedValue(sheet([], { version: 2 }))
    await pressIn('Discard draft')
    expect(api.removeTimetable).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, 'draft-1', 1)
    await waitFor(() => expect(bar()).toHaveTextContent('0 classes a week'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('when someone else saved meanwhile', () => {
  const theirs = sheet([timetable({ entries: [entry(3, 'p3', 'art')] })], { version: 5 })
  async function refused() {
    await openSheet(sheet([timetable()]))
    await addClass('Monday, Period 2', 'Calculus (CALC)')
    save.mockRejectedValueOnce(changed())
    read.mockResolvedValue(theirs)
    await press('Save draft')
    await screen.findByRole('button', { name: 'Show their version' })
  }

  it('saves neither until one is chosen, and can take theirs', async () => {
    await refused()
    await press('Save draft')
    expect(within(bar()).getByRole('alert')).toHaveTextContent('Choose which version to keep first.')
    expect(save).toHaveBeenCalledOnce()
    await press('Show their version')
    expect(screen.getByRole('button', { name: /^Wednesday, Period 3: Art/ })).toBeInTheDocument()
    expect(bar()).toHaveTextContent('1 class a week · Saved as a draft')
  })

  it('can keep the changes, now over their version', async () => {
    await refused()
    await press('Keep my changes')
    await press('Save draft')
    expect(save.mock.calls.map((call) => call[2].version)).toEqual([1, 5])
    expect(save.mock.calls[1][2].entries).toEqual([LAB, entry(1, 'p2', 'calc')])
  })
})

describe('clashes', () => {
  const withClashes = () =>
    sheet([
      timetable({
        entries: [LAB, entry(2, 'p2', 'art', 'Hall')],
        clashes: [
          clash(),
          clash({
            kind: 'room',
            blocks: false,
            weekday: 2,
            period_id: 'p2',
            room: 'Hall',
            academic_offering_id: 'art',
          }),
        ],
      }),
    ])

  it('are listed and marked in the week, and stop publishing', async () => {
    await openSheet(withClashes())
    const list = within(screen.getByRole('list', { name: 'Clashes' })).getAllByRole('listitem')
    expect(list[0]).toHaveTextContent('Monday, Period 1Must be fixedProgramming Teacher also teaches Databases')
    expect(list[1]).toHaveTextContent('Tuesday, Period 2WarningThe room Hall is also used for Databases')
    expect(screen.getByRole('heading', { name: '1 clash to fix' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Monday, Period 1: .*\. Clash$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tuesday, Period 2: .*\. Warning$/ })).toBeInTheDocument()
    await press('Publish')
    expect(within(bar()).getByRole('alert')).toHaveTextContent('Fix the 1 clash that must be fixed first.')
    expect(screen.getByRole('button', { name: 'Monday, Period 1' })).toHaveFocus()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('open their period, and are left out once it has changed', async () => {
    await openSheet(withClashes())
    await press('Monday, Period 1')
    await userEvent.click(dialog('Monday, Period 1').getByRole('button', { name: 'Remove Programming' }))
    await pressIn('Done')
    expect(screen.queryByText(/also teaches Databases/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Please check' })).toBeInTheDocument()
    await press('Publish')
    expect(dialog('Publish this timetable?').getByText(/1 warning does not stop it\./)).toBeInTheDocument()
  })
})

it('needs period times and subjects first', async () => {
  const { unmount } = await openSheet(sheet([], { schedule_version: 0, periods: [], working_days: [] }))
  expect(screen.getByRole('link', { name: 'Set period times' })).toHaveAttribute('href', '/timetables/periods')
  unmount()
  queryClient.clear()
  await openSheet(sheet([], { subjects: [] }))
  expect(screen.getByText(/^This section has no subjects yet\./)).toBeInTheDocument()
})

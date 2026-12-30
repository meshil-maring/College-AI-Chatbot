import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import * as api from '../../../services/academics/classTimetablesApi.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import { clash, entry, inUse, saved, SECTION, sheet, signInAgain, timetable } from './fixtures.ts'
import { addClass, bar, dialog, openSheet, press, pressIn } from './sectionPage.tsx'

vi.mock('../../../services/academics/classTimetablesApi.ts')

const read = vi.mocked(api.getSectionTimetable)
const save = vi.mocked(api.saveDraft)
const publish = vi.mocked(api.publishTimetable)
const withdraw = vi.mocked(api.removeTimetable)
const LAB = entry(1, 'p1', 'prog', 'Lab 1')
const later = inUse({ timetable_id: 'later', status: 'upcoming', starts_on: '2026-12-21', entries: [LAB] })
const askAndPublish = async () => {
  await press('Publish')
  await pressIn('Publish')
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  signInAgain()
  save.mockResolvedValue(saved(2))
  publish.mockResolvedValue(saved(3))
})

describe('publishing', () => {
  it('asks, saves what has changed, then publishes that and shows it', async () => {
    await openSheet(sheet([timetable()]))
    await addClass('Tuesday, Period 1', 'Calculus (CALC)')
    await press('Publish')
    expect(
      dialog('Publish this timetable?').getByText(/^Teachers and students see it, and it holds from/),
    ).toBeVisible()
    expect(save).not.toHaveBeenCalled()
    read.mockResolvedValue(sheet([inUse({ timetable_id: 'draft-1' })], { version: 3 }))
    await pressIn('Publish')
    expect(save).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, {
      version: 1,
      starts_on: '2026-12-21',
      entries: [LAB, entry(2, 'p1', 'calc')],
    })
    expect(publish).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, 2)
    expect(await screen.findByRole('heading', { name: 'In use now' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save draft' })).not.toBeInTheDocument()
  })

  it('publishes a saved draft as it is, and opens the one that begins later', async () => {
    await openSheet(sheet([inUse(), timetable()]))
    expect(screen.getByRole('button', { name: 'Draft' })).toHaveAttribute('aria-pressed', 'true')
    read.mockResolvedValue(sheet([inUse(), { ...later, timetable_id: 'draft-1' }], { version: 3 }))
    await askAndPublish()
    expect(save).not.toHaveBeenCalled()
    expect(publish).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, 2)
    expect(await screen.findByRole('heading', { name: /^From .*21.*2026$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Draft' })).not.toBeInTheDocument()
  })

  it('goes back to the week with the clashes when the server finds some', async () => {
    await openSheet()
    await addClass('Monday, Period 1', 'Programming (PROG)', 'Lab 1')
    save.mockResolvedValue(saved(1))
    publish.mockRejectedValue(new AdminApiError(409, 'This timetable has clashes. Fix them before you publish.'))
    read.mockResolvedValue(sheet([timetable({ starts_on: '2026-12-16', clashes: [clash()] })]))
    await askAndPublish()
    expect(await screen.findByRole('list', { name: 'Clashes' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(bar()).getByRole('alert')).toHaveTextContent('This timetable has clashes.')
    expect(bar()).toHaveTextContent('Saved as a draft · 1 clash to fix')
  })

  it('can be tried again after the week was saved but not published', async () => {
    publish.mockRejectedValueOnce(new AdminApiError(503, 'The service is not available. Try again.'))
    save.mockResolvedValueOnce(saved(1)).mockResolvedValueOnce(saved(2))
    await openSheet()
    await addClass('Monday, Period 1', 'Programming (PROG)')
    await askAndPublish()
    expect(await dialog('Publish this timetable?').findByRole('alert')).toHaveTextContent('Try again.')
    await pressIn('Publish')
    expect(save.mock.calls.map((call) => call[2].version)).toEqual([0, 1])
    expect(publish.mock.calls.map((call) => call[2])).toEqual([1, 2])
  })
})

describe('a published timetable', () => {
  it('is read only, and is changed from next Monday by a new draft', async () => {
    await openSheet(sheet([inUse()], { version: 7 }))
    expect(screen.getByText(/^Used from .* to .*29.*2027\. Published by Asha Admin, /)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Week, in use now' })).toHaveTextContent('Programming')
    expect(screen.queryByRole('button', { name: /^Add a class/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Withdraw' })).not.toBeInTheDocument()
    await press('Change this timetable')
    expect(screen.getByLabelText('Start day')).toHaveValue('2026-12-21')
    expect(bar()).toHaveTextContent('2 classes a week · Not saved yet')
    fireEvent.change(screen.getByLabelText('Start day'), { target: { value: '2027-01-04' } })
    await press('Save draft')
    expect(save).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, {
      version: 7,
      starts_on: '2027-01-04',
      entries: inUse().entries,
    })
  })

  it('stays as it was when the new draft is discarded before the first save', async () => {
    await openSheet(sheet([inUse()]))
    await press('Change this timetable')
    await press('Discard')
    await pressIn('Discard draft')
    expect(screen.getByRole('heading', { name: 'In use now' })).toBeInTheDocument()
    expect(withdraw).not.toHaveBeenCalled()
  })

  it('can be withdrawn before it begins', async () => {
    withdraw.mockResolvedValue(saved(3, 'later'))
    await openSheet(sheet([inUse(), later]))
    expect(screen.getByRole('heading', { name: 'In use now' })).toBeInTheDocument()
    await press(/^From /)
    await press('Withdraw')
    read.mockResolvedValue(sheet([inUse()], { version: 3 }))
    await pressIn('Withdraw timetable')
    expect(withdraw).toHaveBeenCalledExactlyOnceWith('jwt', SECTION, 'later', 2)
    expect(await screen.findByRole('heading', { name: 'In use now' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows clashes that came after it was published', async () => {
    await openSheet(sheet([inUse({ clashes: [clash()] })]))
    expect(screen.getByRole('heading', { name: '1 clash' })).toBeInTheDocument()
    expect(screen.getByText(/^Found after this timetable was published\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Monday, Period 1' })).not.toBeInTheDocument()
  })

  it('offers nothing to someone who only views it', async () => {
    await openSheet(sheet([inUse(), later], { can_change: false }))
    for (const name of ['Change this timetable', 'Withdraw', 'Draft'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('says so when none is published for someone who only views', async () => {
    await openSheet(sheet([], { can_change: false }))
    expect(screen.getByText('No timetable is published for this section yet.')).toBeInTheDocument()
  })
})

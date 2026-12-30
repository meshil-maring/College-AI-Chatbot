import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import * as api from '../../../services/academics/classTimetablesApi.ts'
import { entry, saved, sheet, signInAgain, timetable } from './fixtures.ts'
import { addClass, dialog, openSheet, press, pressIn } from './sectionPage.tsx'

vi.mock('../../../services/academics/classTimetablesApi.ts')

const save = vi.mocked(api.saveDraft)
const lab = ['p1', 'p2'].map((period) => entry(1, period, 'prog', 'Lab 1'))
const subjects = () => dialog().getAllByRole<HTMLSelectElement>('combobox', { name: 'Subject' })
const length = () => dialog().getByRole<HTMLSelectElement>('combobox', { name: 'For how long' })
const optionsOf = (select: HTMLSelectElement) => [...select.options].map((option) => option.text)
/** What would be sent for the week as it stands. */
async function sent() {
  await press('Save draft')
  return save.mock.lastCall?.[2].entries
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  signInAgain()
  save.mockResolvedValue(saved(1))
})

describe('the classes of one period', () => {
  it('names the period with its times and the teacher of the subject', async () => {
    await openSheet()
    await press('Add a class: Monday, Period 1')
    expect(dialog('Monday, Period 1').getByText(/^9:00.* to 10:00/)).toBeInTheDocument()
    expect(optionsOf(subjects()[0])).toEqual([
      'Choose a subject',
      'Programming (PROG)',
      'Calculus (CALC)',
      'Art (ART) – optional',
      'Music (MUSIC) – optional',
    ])
    await userEvent.selectOptions(subjects()[0], 'prog')
    expect(subjects()[0]).toHaveAccessibleDescription('Taught by Programming Teacher')
    await userEvent.selectOptions(subjects()[0], 'calc')
    expect(subjects()[0]).toHaveAccessibleDescription('Teacher not assigned yet')
  })

  it('needs a subject, and changes nothing when it is cancelled', async () => {
    await openSheet()
    await press('Add a class: Monday, Period 1')
    await pressIn('Done')
    expect(dialog().getByRole('alert')).toHaveTextContent('Choose a subject, or remove it.')
    expect(subjects()[0]).toHaveFocus()
    await userEvent.selectOptions(subjects()[0], 'prog')
    await pressIn('Cancel')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a class: Monday, Period 1' })).toHaveFocus()
  })

  it('takes several periods in a row, over a break, and says what that replaces', async () => {
    await openSheet()
    await addClass('Monday, Period 2', 'Calculus (CALC)')
    await press('Add a class: Monday, Period 1')
    await userEvent.selectOptions(subjects()[0], 'prog')
    expect(optionsOf(length())).toEqual([
      'Period 1 only',
      'Period 1 to Period 2 (2 periods)',
      'Period 1 to Period 3 (3 periods)',
    ])
    await userEvent.selectOptions(length(), '3')
    expect(length()).toHaveAccessibleDescription('This replaces what is in Period 2.')
    await pressIn('Done')
    expect(await sent()).toEqual(['p1', 'p2', 'p3'].map((period) => entry(1, period, 'prog')))
  })

  it('changes a class for as long as it runs, or only here', async () => {
    await openSheet(sheet([timetable({ entries: lab })]))
    await press(/^Monday, Period 1/)
    expect(length()).toHaveValue('2')
    const room = dialog().getByRole('combobox', { name: 'Room (optional)' })
    await userEvent.clear(room)
    await userEvent.type(room, 'Lab 2')
    await pressIn('Done')
    await press(/^Monday, Period 1/)
    await userEvent.selectOptions(length(), '1')
    await userEvent.click(dialog().getByRole('button', { name: 'Remove Programming' }))
    expect(dialog().getByText('No class in this period.')).toBeInTheDocument()
    await pressIn('Done')
    expect(await sent()).toEqual([entry(1, 'p2', 'prog', 'Lab 2')])
  })

  it('holds two subjects at once, and warns unless both are optional or for a part of the section', async () => {
    await openSheet()
    await press('Add a class: Monday, Period 1')
    await userEvent.selectOptions(subjects()[0], 'art')
    await pressIn('Add another subject at this time')
    expect(optionsOf(subjects()[1])).not.toContain('Art (ART) – optional')
    await userEvent.selectOptions(subjects()[1], 'music')
    expect(dialog().queryByRole('status')).not.toBeInTheDocument()
    await userEvent.selectOptions(subjects()[1], 'prog')
    expect(dialog().getByRole('status')).toHaveTextContent('Students cannot be in two classes at once.')
    const parts = dialog().getAllByRole('checkbox', { name: 'Only a part of the section' })
    await userEvent.click(parts[0])
    await userEvent.click(parts[1])
    expect(dialog().queryByRole('status')).not.toBeInTheDocument()
    await pressIn('Done')
    expect(await sent()).toEqual([entry(1, 'p1', 'art', null, true), entry(1, 'p1', 'prog', null, true)])
  })
})

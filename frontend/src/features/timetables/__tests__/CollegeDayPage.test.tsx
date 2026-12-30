import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import * as api from '../../../services/academics/classTimetablesApi.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import type { CollegeSchedule } from '../../../types/timetable/classTimetables.ts'
import CollegeDayPage from '../day/CollegeDayPage.tsx'
import { PLACE, schedule, signInAgain, SOURCE, TENANT } from './fixtures.ts'
import { press } from './sectionPage.tsx'

vi.mock('../../../services/academics/classTimetablesApi.ts')

const read = vi.mocked(api.getCollegeSchedule)
const save = vi.mocked(api.saveCollegeSchedule)
async function openDay(data: CollegeSchedule = schedule()) {
  read.mockResolvedValue(data)
  const view = render(<CollegeDayPage source={SOURCE} place={PLACE} />)
  await screen.findByRole('heading', { name: 'Working days and periods' })
  return view
}
const period = (name: string) => within(screen.getByRole('group', { name }))
const day = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  signInAgain()
  save.mockResolvedValue({ institution_id: TENANT, schedule_version: 4 })
})

describe('the college day', () => {
  it('offers usual times before the first save, and sends them once they are accepted', async () => {
    await openDay(schedule({ schedule_version: 0, working_days: [], periods: [] }))
    expect(screen.getByText(/^Nothing is saved yet\. These times are only a suggestion/)).toBeInTheDocument()
    expect(day('Saturday')).toBeChecked()
    expect(day('Sunday')).not.toBeChecked()
    read.mockResolvedValue(schedule({ schedule_version: 1 }))
    await press('Save period times')
    const [token, body] = save.mock.calls[0]
    expect([token, body.version, body.working_days]).toEqual(['jwt', 0, [1, 2, 3, 4, 5, 6]])
    expect(body.periods).toHaveLength(8)
    expect(body.periods.every((item) => item.period_id === null)).toBe(true)
    await waitFor(() => expect(screen.queryByText(/only a suggestion/)).not.toBeInTheDocument())
  })

  it('changes days, names and times, and adds and removes periods', async () => {
    await openDay()
    await press('Save period times')
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing has changed since the last save.')
    await userEvent.click(day('Thursday'))
    fireEvent.change(period('Period 1').getByLabelText('Name'), { target: { value: 'First' } })
    fireEvent.change(period('Period 2').getByLabelText('Ends'), { target: { value: '10:50' } })
    await press('Remove Period 3')
    await press('Add a period or break')
    expect(screen.getByText('3 periods for classes · Not saved yet')).toBeInTheDocument()
    await press('Save period times')
    expect(save).toHaveBeenCalledExactlyOnceWith('jwt', {
      version: 3,
      time_zone: 'Asia/Kolkata',
      working_days: [1, 2, 3, 4],
      periods: [
        { period_id: 'p1', name: 'First', starts_at: '09:00', ends_at: '10:00', is_break: false },
        { period_id: 'p2', name: 'Period 2', starts_at: '10:00', ends_at: '10:50', is_break: false },
        { period_id: 'lunch', name: 'Lunch', starts_at: '11:00', ends_at: '11:30', is_break: true },
        { period_id: null, name: 'Period 3', starts_at: '11:30', ends_at: '12:20', is_break: false },
      ],
    })
  })

  it('says what is wrong and goes to it', async () => {
    await openDay()
    fireEvent.change(period('Period 2').getByLabelText('Starts'), { target: { value: '09:30' } })
    await press('Save period times')
    expect(screen.getByRole('alert')).toHaveTextContent('Period 2 starts before Period 1 ends.')
    expect(period('Period 2').getByLabelText('Starts')).toHaveFocus()
    expect(period('Period 2').getByLabelText('Starts')).toBeInvalid()
    expect(save).not.toHaveBeenCalled()
  })

  it('keeps the days and periods that timetables use', async () => {
    await openDay(schedule({ used_weekdays: [1], used_period_ids: ['p1'] }))
    expect(day('Monday')).toBeDisabled()
    expect(day('Tuesday')).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Remove Period 1' })).toBeDisabled()
    expect(period('Period 1').getByRole('checkbox', { name: 'Break' })).toBeDisabled()
    expect(period('Period 1').getByLabelText('Name')).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Remove Period 2' })).toBeEnabled()
  })

  it('lets the administrator choose when someone else changed it first', async () => {
    await openDay()
    await userEvent.click(day('Friday'))
    save.mockRejectedValueOnce(new AdminApiError(409, 'Someone else changed this after you opened it.'))
    read.mockResolvedValue(schedule({ schedule_version: 9, working_days: [1] }))
    await press('Save period times')
    await userEvent.click(await screen.findByRole('button', { name: 'Keep my changes' }))
    await press('Save period times')
    expect(save.mock.calls.map((call) => [call[1].version, call[1].working_days])).toEqual([
      [3, [1, 2, 3, 5]],
      [9, [1, 2, 3, 5]],
    ])
  })

  it('is only read by a Head of Department', async () => {
    await openDay(schedule({ can_change: false }))
    expect(screen.getByText('Monday, Tuesday, Wednesday')).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'Table of periods' })).getAllByRole('row')
    expect(rows[3]).toHaveTextContent(/^Lunch11:00.*11:30.*Break$/)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('No holidays from today on.')).toBeInTheDocument()
  })

  it('tells a Head that the times are not set yet', async () => {
    await openDay(schedule({ can_change: false, schedule_version: 0, periods: [], working_days: [] }))
    expect(screen.getByText(/^The period times are not set yet\./)).toBeInTheDocument()
  })
})

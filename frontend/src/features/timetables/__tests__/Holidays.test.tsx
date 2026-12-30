import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import * as api from '../../../services/academics/classTimetablesApi.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import Holidays from '../day/Holidays.tsx'
import { schedule, signInAgain, SOURCE, TENANT } from './fixtures.ts'
import { press, pressIn } from './sectionPage.tsx'

vi.mock('../../../services/academics/classTimetablesApi.ts')

const add = vi.mocked(api.addHoliday)
const remove = vi.mocked(api.removeHoliday)
const HOLIDAYS = [
  { holiday_id: 'h1', name: 'Diwali', starts_on: '2026-11-07', ends_on: '2026-11-09' },
  { holiday_id: 'h2', name: 'Republic Day', starts_on: '2027-01-26', ends_on: '2027-01-26' },
]
const open = (changes = {}) => render(<Holidays source={SOURCE} data={schedule({ holidays: HOLIDAYS, ...changes })} />)
const enter = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  signInAgain()
  add.mockResolvedValue({ institution_id: TENANT, holiday_id: 'h3' })
  remove.mockResolvedValue({ institution_id: TENANT, holiday_id: 'h2' })
})

it('lists the holidays to come, and the earlier ones apart', () => {
  open()
  const coming = within(screen.getByRole('list', { name: 'Holidays' })).getAllByRole('listitem')
  expect(coming).toHaveLength(1)
  expect(coming[0]).toHaveTextContent(/^Republic Day.*26.*2027Remove$/)
  expect(screen.getByText('Earlier holidays (1)')).toBeInTheDocument()
  expect(within(screen.getByRole('list', { name: 'Earlier holidays' })).getByText(/7.* to .*9/)).toBeInTheDocument()
})

it('adds a holiday of one day when the last day is left empty', async () => {
  open()
  enter('Holiday', ' Pongal ')
  enter('First day', '2027-01-14')
  await press('Add holiday')
  expect(add).toHaveBeenCalledExactlyOnceWith('jwt', {
    name: 'Pongal',
    starts_on: '2027-01-14',
    ends_on: '2027-01-14',
  })
  await waitFor(() => expect(screen.getByLabelText('Holiday')).toHaveValue(''))
  expect(screen.getByLabelText('Holiday')).toHaveFocus()
})

it.each([
  ['no name', '', '2027-01-14', '', 'Enter the name of the holiday.', 'Holiday'],
  ['no first day', 'Pongal', '', '', 'Choose the first day.', 'First day'],
  ['an end before its start', 'Pongal', '2027-01-14', '2027-01-13', /on or after the first day/, 'Last day (optional)'],
  ['more than 120 days', 'Pongal', '2027-01-14', '2027-05-15', /120 days at most/, 'Last day (optional)'],
])('refuses %s', async (_what, name, first, last, problem, field) => {
  open()
  enter('Holiday', name)
  enter('First day', first)
  enter('Last day (optional)', last)
  await press('Add holiday')
  expect(screen.getByRole('alert')).toHaveTextContent(problem)
  expect(screen.getByLabelText(field)).toHaveFocus()
  expect(add).not.toHaveBeenCalled()
})

it('keeps what was entered when the server refuses it', async () => {
  add.mockRejectedValue(new AdminApiError(409, 'This holiday is already on the list.'))
  open()
  enter('Holiday', 'Republic Day')
  enter('First day', '2027-01-26')
  await press('Add holiday')
  expect(await screen.findByRole('alert')).toHaveTextContent('This holiday is already on the list.')
  expect(screen.getByLabelText('Holiday')).toHaveValue('Republic Day')
})

it('removes a holiday after asking', async () => {
  open()
  await press('Remove Republic Day')
  expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
    /^Republic Day, .*Timetables show classes on these days again\.$/,
  )
  await pressIn('Remove holiday')
  expect(remove).toHaveBeenCalledExactlyOnceWith('jwt', 'h2')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

it('is only read by those who do not set it', async () => {
  open({ can_change: false })
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  await userEvent.click(screen.getByText('Earlier holidays (1)'))
  expect(screen.getByText('Diwali')).toBeVisible()
})

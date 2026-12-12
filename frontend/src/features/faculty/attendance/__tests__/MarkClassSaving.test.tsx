import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { notification } from '../../../../lib/notifications/notification.ts'
import { queryClient } from '../../../../lib/queryClient.ts'
import * as api from '../../../../services/academics/classAttendanceApi.ts'
import { AdminApiError } from '../../../../services/admin/http.ts'
import type { AttendanceSaved } from '../../../../types/attendance.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import MarkClassPage from '../mark/MarkClassPage.tsx'
import { dropDraft } from '../mark/useMarkDraft.ts'
import { register, saved, SOURCE } from './fixtures.ts'

vi.mock('../../../../services/academics/classAttendanceApi.ts')

const read = vi.mocked(api.getClassRegister)
const send = vi.mocked(api.markClass)
const REGISTER = `/faculty/classes/${OFFERING}/attendance`
const KEPT = 'Your unsaved marks were kept.'

async function open(source = SOURCE) {
  const view = render(<MarkClassPage source={source} offeringId={OFFERING} />)
  await screen.findByRole('searchbox')
  return view
}
const present = () => userEvent.click(screen.getByRole('button', { name: /present$/ }))
const saveButton = () => screen.getByRole('button', { name: /^(Save attendance|Saving…)$/ })
const day = () => screen.getByLabelText('Day of the class')
const chosen = () => screen.queryAllByRole('radio', { checked: true })

/** A save whose answer the test gives when it wants to. */
function pendingSave() {
  let resolve!: (value: AttendanceSaved) => void
  let reject!: (error: Error) => void
  send.mockReturnValue(
    new Promise((yes, no) => {
      resolve = yes
      reject = no
    }),
  )
  return { resolve, reject }
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  dropDraft(SOURCE.scope, OFFERING)
  read.mockResolvedValue(register())
  send.mockResolvedValue(saved())
  window.history.replaceState(null, '', `${REGISTER}/new`)
})

describe('saving a class', () => {
  it('sends a class once however often the button is pressed, then goes back to the attendance', async () => {
    const answer = pendingSave()
    await open()
    await present()
    const pages = window.history.length
    await userEvent.dblClick(saveButton())
    expect(saveButton()).toBeDisabled()
    expect(day()).toBeDisabled()
    expect(chosen()[0]).toBeDisabled()
    await act(async () => answer.resolve(saved()))
    await waitFor(() => expect(window.location.pathname).toBe(REGISTER))
    // The saved form is not a page to come back to.
    expect(window.history.length).toBe(pages)
    expect(await screen.findByText('Attendance saved')).toBeInTheDocument()
    expect(send).toHaveBeenCalledExactlyOnceWith('jwt', OFFERING, {
      held_on: '2026-12-12',
      class_number: 1,
      marks: { 'student-asha': 'present', 'student-bina': 'present' },
    })
  })

  it('sends it once when both presses arrive before the button can switch itself off', async () => {
    const answer = pendingSave()
    await open()
    await present()
    const button = saveButton()
    act(() => {
      button.click()
      button.click()
    })
    await act(async () => answer.resolve(saved()))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('keeps the marks and reads the class again when it changed meanwhile', async () => {
    const message = 'This class or another one on that day was saved meanwhile.'
    send.mockRejectedValue(new AdminApiError(409, message, undefined, 'ATTENDANCE_DAY_CHANGED'))
    await open()
    await present()
    await userEvent.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    expect(chosen()).toHaveLength(2)
    expect(window.location.pathname).toBe(`${REGISTER}/new`)
    expect(screen.queryByText('Attendance saved')).not.toBeInTheDocument()
  })

  it('does not report a save that names another institution', async () => {
    send.mockResolvedValue(saved({ institution_id: 'someone-else' }))
    await open()
    await present()
    await userEvent.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('The saved attendance could not be confirmed.')
    expect(chosen()).toHaveLength(2)
  })

  it('forgets the marks once they are saved', async () => {
    const { unmount } = await open()
    await present()
    await userEvent.click(saveButton())
    await waitFor(() => expect(window.location.pathname).toBe(REGISTER))
    unmount()
    await open()
    expect(chosen()).toHaveLength(0)
    expect(screen.queryByText(KEPT)).not.toBeInTheDocument()
  })
})

describe('leaving with unsaved marks', () => {
  it('keeps them for the way back, and starts again when asked', async () => {
    const { unmount } = await open()
    await userEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Bina Das' })).getByRole('radio', { name: 'Late' }),
    )
    unmount()
    await open()
    expect(screen.getByText(KEPT)).toBeInTheDocument()
    expect(
      within(screen.getByRole('radiogroup', { name: 'Bina Das' })).getByRole('radio', { name: 'Late' }),
    ).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }))
    expect(chosen()).toHaveLength(0)
    expect(screen.queryByText(KEPT)).not.toBeInTheDocument()
  })

  it('does not bring them back for a day that can no longer be marked', async () => {
    const { unmount } = await open()
    fireEvent.change(day(), { target: { value: '2026-12-05' } })
    await present()
    unmount()
    queryClient.clear()
    read.mockResolvedValue(register({ editable_from: '2026-12-06', editable_until: '2026-12-13' }))
    await open()
    expect(chosen()).toHaveLength(0)
    expect(day()).toHaveValue('2026-12-13')
  })

  it('never shows them to another sign-in, and drops them then', async () => {
    const first = await open()
    await present()
    first.unmount()
    const second = await open({ ...SOURCE, scope: 'scope-2' })
    expect(chosen()).toHaveLength(0)
    second.unmount()
    await open()
    expect(chosen()).toHaveLength(0)
  })

  it('lets the browser ask before the tab is closed, only while marks are unsaved', async () => {
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    const { unmount } = await open()
    expect(closing()).toBe(false)
    await present()
    expect(closing()).toBe(true)
    unmount()
    expect(closing()).toBe(false)
  })
})

describe('leaving while a class is being saved', () => {
  it('says it was saved and forgets the marks', async () => {
    const answer = pendingSave()
    const { unmount } = await open()
    await present()
    await userEvent.click(saveButton())
    unmount()
    window.history.replaceState(null, '', '/faculty/notices')
    await act(async () => answer.resolve(saved()))
    expect(await screen.findByText('Attendance saved')).toBeInTheDocument()
    // The member is somewhere else by now and stays there.
    expect(window.location.pathname).toBe('/faculty/notices')
    await open()
    expect(chosen()).toHaveLength(0)
  })

  it('says it failed and keeps the marks', async () => {
    const answer = pendingSave()
    const { unmount } = await open()
    await present()
    await userEvent.click(saveButton())
    unmount()
    await act(async () => answer.reject(new AdminApiError(403, 'Only a Head of Department can do this now.')))
    expect(await screen.findByText('Attendance was not saved')).toBeInTheDocument()
    await open()
    expect(chosen()).toHaveLength(2)
  })

  it('says nothing to whoever is there after signing out', async () => {
    const answer = pendingSave()
    const { unmount } = await open()
    await present()
    await userEvent.click(saveButton())
    unmount()
    queryClient.clear()
    await act(async () => answer.resolve(saved()))
    // Messages appear in order: once this one is there, an earlier one would be too.
    act(() => void notification.success('A later message'))
    expect(await screen.findByText('A later message')).toBeInTheDocument()
    expect(screen.queryByText('Attendance saved')).not.toBeInTheDocument()
  })
})

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { queryClient } from '../../../lib/queryClient.ts'
import * as api from '../../../services/students/transferApi.ts'
import type { DirectTransferOptions, DirectTransferStudents } from '../../../types/transfer.ts'
import { invalidateMyClasses } from '../../faculty/classes/classQueries.ts'
import DirectTransferPage from './DirectTransferPage.tsx'
import { currentFixture, optionFixture, sectionFixture } from '../__tests__/transferFixture.ts'

const auth = vi.hoisted(() => ({
  accessToken: 'token-1',
  role: 'admin',
  sessionGeneration: 1,
  user: { user_id: 'user-1', institution_id: 'tenant-1', effective_permissions: [] as string[] },
}))
vi.mock('../../auth/session/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../../../services/students/transferApi.ts')
vi.mock('../../faculty/classes/classQueries.ts')

function studentsFixture(overrides: Partial<DirectTransferStudents> = {}): DirectTransferStudents {
  return {
    institution_id: 'tenant-1',
    can_transfer: true,
    actor_role: 'admin',
    students: [
      {
        student_id: 'student-1',
        student_name: 'Asha Rao',
        register_number: 'REG-001',
        current_section: sectionFixture(),
        registration_status: 'registered',
        has_open_request: false,
      },
      {
        student_id: 'student-2',
        student_name: 'Ravi Kumar',
        register_number: 'REG-002',
        current_section: sectionFixture({ section_name: 'C' }),
        registration_status: 'assigned',
        has_open_request: true,
      },
    ],
    ...overrides,
  }
}

function optionsFixture(overrides: Partial<DirectTransferOptions> = {}): DirectTransferOptions {
  return {
    institution_id: 'tenant-1',
    student_id: 'student-1',
    actor_role: 'admin',
    can_override_semester: true,
    current: currentFixture(),
    has_open_request: false,
    options: [
      optionFixture({ same_semester: true }),
      optionFixture({
        academic_section_id: 'section-bsc-7',
        section_name: 'S7',
        program_name: 'B.Sc Physics',
        program_semester_name: 'Semester 7',
        transfer_type: 'program_transfer',
        same_semester: false,
      }),
    ],
    ...overrides,
  }
}

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  vi.mocked(api.getDirectTransferStudents).mockResolvedValue(studentsFixture())
  vi.mocked(api.getDirectTransferOptions).mockResolvedValue(optionsFixture())
})
afterEach(() => queryClient.clear())

it('transfers the chosen student immediately with a reason', async () => {
  vi.mocked(api.directTransfer).mockResolvedValue({
    transfer_request_id: 'request-9',
    institution_id: 'tenant-1',
    student_id: 'student-1',
    status: 'approved',
  })
  render(<DirectTransferPage />)
  fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'reg-001' } })
  expect(screen.queryByText(/Ravi Kumar/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Asha Rao/ }))
  fireEvent.click(await screen.findByRole('radio', { name: /Section B/ }))
  fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: '  Balancing section sizes  ' } })
  const submit = screen.getByRole('button', { name: 'Transfer student' })
  expect(submit).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: /register again/ }))
  fireEvent.click(submit)
  await waitFor(() =>
    expect(api.directTransfer).toHaveBeenCalledExactlyOnceWith('token-1', {
      student_id: 'student-1',
      to_section_id: 'section-b',
      reason: 'Balancing section sizes',
      allow_other_semester: false,
    }),
  )
  expect(await screen.findByText(/Asha Rao was moved to/)).toBeInTheDocument()
  await waitFor(() => expect(invalidateMyClasses).toHaveBeenCalledOnce())
})

it('sends a student with an open request back to Transfer Requests', async () => {
  vi.mocked(api.getDirectTransferOptions).mockResolvedValue(
    optionsFixture({ student_id: 'student-2', has_open_request: true }),
  )
  render(<DirectTransferPage />)
  fireEvent.click(await screen.findByRole('button', { name: /Ravi Kumar/ }))
  expect(await screen.findByText(/has an open transfer request/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Transfer student' })).not.toBeInTheDocument()
})

it('explains the department limit to an HOD and refuses non-reviewers', async () => {
  auth.role = 'faculty'
  vi.mocked(api.getDirectTransferStudents).mockResolvedValue(studentsFixture({ actor_role: 'hod' }))
  const { unmount } = render(<DirectTransferPage />)
  expect(await screen.findByText(/As Head of Department/)).toBeInTheDocument()
  unmount()
  queryClient.clear()
  vi.mocked(api.getDirectTransferStudents).mockResolvedValue(
    studentsFixture({ can_transfer: false, actor_role: null, students: [] }),
  )
  render(<DirectTransferPage />)
  expect(await screen.findByText(/Only administrators and current Heads of Department/)).toBeInTheDocument()
  auth.role = 'admin'
})

it('hides other semesters until an administrator overrides with a second confirmation', async () => {
  vi.mocked(api.directTransfer).mockResolvedValue({
    transfer_request_id: 'request-10',
    institution_id: 'tenant-1',
    student_id: 'student-1',
    status: 'approved',
  })
  render(<DirectTransferPage />)
  fireEvent.click(await screen.findByRole('button', { name: /Asha Rao/ }))
  await screen.findByRole('radio', { name: /Section B/ })
  expect(screen.queryByRole('radio', { name: /B.Sc Physics/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: /Show other semesters/ }))
  fireEvent.click(screen.getByRole('radio', { name: /B.Sc Physics/ }))
  fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Lateral entry approved by board' } })
  fireEvent.click(screen.getByRole('checkbox', { name: /register again/ }))
  const submit = screen.getByRole('button', { name: 'Transfer student' })
  expect(submit).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: /from Semester 3 to Semester 7/ }))
  fireEvent.click(submit)
  await waitFor(() =>
    expect(api.directTransfer).toHaveBeenCalledExactlyOnceWith('token-1', {
      student_id: 'student-1',
      to_section_id: 'section-bsc-7',
      reason: 'Lateral entry approved by board',
      allow_other_semester: true,
    }),
  )
})

it('never offers the override to a Head of Department', async () => {
  auth.role = 'faculty'
  vi.mocked(api.getDirectTransferStudents).mockResolvedValue(studentsFixture({ actor_role: 'hod' }))
  vi.mocked(api.getDirectTransferOptions).mockResolvedValue(
    optionsFixture({ actor_role: 'hod', can_override_semester: false }),
  )
  render(<DirectTransferPage />)
  fireEvent.click(await screen.findByRole('button', { name: /Asha Rao/ }))
  await screen.findByRole('radio', { name: /Section B/ })
  expect(screen.queryByRole('checkbox', { name: /Show other semesters/ })).not.toBeInTheDocument()
  auth.role = 'admin'
})

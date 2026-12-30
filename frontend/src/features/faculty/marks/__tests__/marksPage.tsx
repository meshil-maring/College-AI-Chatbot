import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import * as api from '../../../../services/academics/classMarksApi.ts'
import type { AssessmentRecord } from '../../../../types/faculty/classMarks.ts'
import { OFFERING } from '../../classes/__tests__/fixtures.ts'
import AssessmentPage from '../entry/AssessmentPage.tsx'
import { ASSESSMENT, record, SOURCE } from './fixtures.ts'

/** Opens one test as its page does, and what a teacher does there. The test mocks the API. */
export async function openMarks(data: AssessmentRecord = record(), source = SOURCE) {
  vi.mocked(api.getAssessment).mockResolvedValue(data)
  const view = render(<AssessmentPage source={source} offeringId={OFFERING} assessmentId={ASSESSMENT} />)
  await screen.findByRole('heading', { level: 1, name: data.name })
  return view
}
export const markOf = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name })
export const absentOf = (name: string) =>
  within(markOf(name).closest('li')!).getByRole<HTMLInputElement>('checkbox', { name: 'Absent' })
export async function enter(name: string, text: string) {
  await userEvent.clear(markOf(name))
  if (text) await userEvent.type(markOf(name), text)
}
export const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
export const confirmPublish = () =>
  userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish' }))

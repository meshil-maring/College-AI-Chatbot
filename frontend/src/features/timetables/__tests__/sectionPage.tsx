import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import * as api from '../../../services/academics/classTimetablesApi.ts'
import type { SectionTimetable } from '../../../types/timetable/classTimetables.ts'
import SectionTimetablePage from '../week/SectionTimetablePage.tsx'
import { PLACE, SECTION, sheet, SOURCE } from './fixtures.ts'

/** Opens a section's timetable as its page does, and what a maker does there. The test mocks the API. */
export async function openSheet(data: SectionTimetable = sheet()) {
  vi.mocked(api.getSectionTimetable).mockResolvedValue(data)
  const view = render(<SectionTimetablePage source={SOURCE} place={PLACE} sectionId={SECTION} />)
  await screen.findByRole('heading', { level: 1, name: 'Timetable of CSE 2026 · Section A' })
  return view
}
export const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
export const dialog = (name?: string) => within(screen.getByRole('dialog', name ? { name } : undefined))
export const pressIn = (name: string | RegExp) => userEvent.click(dialog().getByRole('button', { name }))
/** Opens a period and fills it with one subject. */
export async function addClass(place: string, subject: string, room?: string) {
  await press(`Add a class: ${place}`)
  await userEvent.selectOptions(dialog(place).getByRole('combobox', { name: 'Subject' }), subject)
  if (room) await userEvent.type(dialog().getByRole('combobox', { name: 'Room (optional)' }), room)
  await pressIn('Done')
}
export const bar = () => document.querySelector<HTMLElement>('[data-save-bar]')!

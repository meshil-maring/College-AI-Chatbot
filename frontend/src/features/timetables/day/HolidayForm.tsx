import { useRef, useState, type FormEvent } from 'react'
import { addHoliday } from '../../../services/academics/classTimetablesApi.ts'
import type { HolidayDetails } from '../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS, SELECT_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import { useTimetableChange } from '../useTimetableChange.ts'

const EMPTY: HolidayDetails = { name: '', starts_on: '', ends_on: '' }
const LONGEST = 120
const DAY = 86_400_000

/** What is wrong with a holiday, and in which field; the last day may be left empty. */
function holidayProblem({ name, starts_on, ends_on }: HolidayDetails): [keyof HolidayDetails, string] | null {
  if (!name) return ['name', 'Enter the name of the holiday.']
  if (!starts_on) return ['starts_on', 'Choose the first day.']
  const days = (Date.parse(ends_on) - Date.parse(starts_on)) / DAY
  if (days < 0) return ['ends_on', 'The last day must be on or after the first day.']
  if (days > LONGEST) return ['ends_on', `A holiday can last ${LONGEST} days at most.`]
  return null
}

/** Adds one holiday of a day or more. */
export default function HolidayForm({ source }: { source: FacultySource }) {
  const [text, setText] = useState(EMPTY)
  const [problem, setProblem] = useState<[keyof HolidayDetails, string] | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const adding = useTimetableChange({
    source,
    send: (details: HolidayDetails) => addHoliday(source.token, details),
    saved: 'Holiday added',
    failed: 'The holiday was not added',
  })
  const focus = (field: string) => form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus()

  function send(event: FormEvent) {
    event.preventDefault()
    const details = { name: text.name.trim(), starts_on: text.starts_on, ends_on: text.ends_on || text.starts_on }
    const wrong = holidayProblem(details)
    setProblem(wrong)
    if (wrong) return focus(wrong[0])
    adding.send(details, () => {
      setText(EMPTY)
      focus('name')
    })
  }
  const field = (name: keyof HolidayDetails) => ({
    name,
    value: text[name],
    readOnly: adding.isSending,
    'aria-invalid': problem?.[0] === name || undefined,
    'aria-describedby': problem?.[0] === name ? 'holiday-problem' : undefined,
    onChange: (event: { target: { value: string } }) => {
      setProblem(null)
      setText((current) => ({ ...current, [name]: event.target.value }))
    },
    className: `${SELECT_CLASS} mt-2 w-full font-normal`,
  })
  const message = problem?.[1] ?? adding.error?.message
  return (
    <form ref={form} onSubmit={send} noValidate aria-label="Add a holiday" className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_11rem_11rem_auto] lg:items-end">
        <label className="text-sm font-medium text-content sm:col-span-2 lg:col-span-1">
          Holiday
          <input type="text" maxLength={80} autoComplete="off" placeholder="Republic Day" {...field('name')} />
        </label>
        <label className="text-sm font-medium text-content">
          First day
          <input type="date" {...field('starts_on')} />
        </label>
        <label className="text-sm font-medium text-content">
          Last day (optional)
          <input type="date" min={text.starts_on || undefined} {...field('ends_on')} />
        </label>
        <button type="submit" disabled={adding.isSending} className={`${BUTTON_CLASS} sm:justify-self-start`}>
          {adding.isSending ? 'Adding…' : 'Add holiday'}
        </button>
      </div>
      {message ? (
        <p id="holiday-problem" role="alert" className="text-sm text-danger">
          {message}
        </p>
      ) : null}
    </form>
  )
}

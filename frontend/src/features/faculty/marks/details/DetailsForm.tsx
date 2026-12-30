import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { AssessmentDetails, AssessmentKind, MarksClass } from '../../../../types/faculty/classMarks.ts'
import { BUTTON_CLASS, PRIMARY_BUTTON_CLASS, SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { KIND_LABEL, KINDS } from '../../../marks/marksLabels.ts'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import { detailsText, readDetails, type DetailsText } from './detailsText.ts'

/** The name, kind, day, maximum and optional pass mark of a test, assignment or practical. */
export default function DetailsForm({
  days,
  item,
  highest,
  submit,
  isSending,
  error,
  onSubmit,
  onCancel,
}: {
  days: Pick<MarksClass, 'held_from' | 'held_until'>
  /** What it is now; left out for a new one. */
  item?: AssessmentDetails
  /** The highest mark a student already has. */
  highest?: number
  submit: string
  isSending: boolean
  error: string | null
  onSubmit: (details: AssessmentDetails) => void
  onCancel?: () => void
}) {
  const [text, setText] = useState<DetailsText>(() =>
    item ? detailsText(item) : { name: '', kind: 'test', held_on: days.held_until, maximum: '', pass_mark: '' },
  )
  const [problem, setProblem] = useState<{ field: keyof DetailsText; problem: string } | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const id = useId()

  const change = (field: keyof DetailsText, value: string) => {
    setProblem(null)
    setText((current) => ({ ...current, [field]: value }))
  }
  function send(event: FormEvent) {
    event.preventDefault()
    if (isSending) return
    const read = readDetails(text, { ...days, heldOn: item?.held_on, highest })
    if ('details' in read) return onSubmit(read.details)
    setProblem(read)
    form.current?.querySelector<HTMLElement>(`[name="${read.field}"]`)?.focus()
  }
  /** What every field shares: its value, its label, and the problem it is in. */
  const field = (name: keyof DetailsText, help?: string) => ({
    id: `${id}-${name}`,
    name,
    value: text[name],
    disabled: isSending,
    'aria-invalid': problem?.field === name || undefined,
    'aria-describedby':
      [help && `${id}-${name}-help`, problem?.field === name && `${id}-problem`].filter(Boolean).join(' ') || undefined,
    className: `${SELECT_CLASS} mt-2 w-full`,
  })

  return (
    <form ref={form} onSubmit={send} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-name`} label="Name" className="sm:col-span-2">
          <input
            {...field('name')}
            type="text"
            maxLength={120}
            placeholder="Test 1"
            onChange={(event) => change('name', event.target.value)}
          />
        </Field>
        <Field id={`${id}-kind`} label="Kind">
          <select {...field('kind')} onChange={(event) => change('kind', event.target.value as AssessmentKind)}>
            {KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABEL[kind]}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id={`${id}-held_on`}
          label="Day"
          help={`From ${formatDay(days.held_from)} to ${formatDay(days.held_until)}.`}
        >
          <input
            {...field('held_on', 'help')}
            type="date"
            min={days.held_from}
            max={days.held_until}
            onChange={(event) => change('held_on', event.target.value)}
          />
        </Field>
        <Field id={`${id}-maximum`} label="Maximum marks">
          <input
            {...field('maximum')}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={7}
            onChange={(event) => change('maximum', event.target.value)}
          />
        </Field>
        <Field
          id={`${id}-pass_mark`}
          label="Pass mark (optional)"
          help="Marks below it are pointed out to you and the student. It blocks nothing."
        >
          <input
            {...field('pass_mark', 'help')}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={7}
            onChange={(event) => change('pass_mark', event.target.value)}
          />
        </Field>
      </div>
      {(problem?.problem ?? error) ? (
        <p id={`${id}-problem`} role="alert" className="text-sm text-danger">
          {problem?.problem ?? error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={isSending} aria-busy={isSending} className={PRIMARY_BUTTON_CLASS}>
          {isSending ? 'Saving…' : submit}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} disabled={isSending} className={BUTTON_CLASS}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  )
}

function Field({
  id,
  label,
  help,
  className,
  children,
}: {
  id: string
  label: string
  help?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-content">
        {label}
      </label>
      {children}
      {help ? (
        <p id={`${id}-help`} className="mt-1 text-xs text-muted">
          {help}
        </p>
      ) : null}
    </div>
  )
}

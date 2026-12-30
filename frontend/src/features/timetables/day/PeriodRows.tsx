import { Plus, X } from 'lucide-react'
import { BUTTON_CLASS, SELECT_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { CLEAR_OF_BARS } from '../../faculty/shared/SaveBar.tsx'
import { fieldName, nextPeriod, type PeriodRow } from './dayEntry.ts'

const MOST_PERIODS = 20
const COLUMNS = 'sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_5rem_2.5rem]'
/** Written over each field on a phone, and once above the list where there is room. */
const LABEL = 'block text-xs text-muted sm:sr-only'

/** The periods and breaks of the college day, in order. One that a timetable uses stays a period. */
export default function PeriodRows({
  rows,
  used,
  wrong,
  disabled,
  onChange,
}: {
  rows: readonly PeriodRow[]
  used: readonly string[]
  /** The name of the field with a problem. */
  wrong?: string
  disabled: boolean
  onChange: (rows: PeriodRow[]) => void
}) {
  const change = (key: string, changes: Partial<PeriodRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)))
  const isUsed = (row: PeriodRow) => row.period_id !== null && used.includes(row.period_id)
  const field = (row: PeriodRow, name: 'name' | 'starts_at' | 'ends_at') => ({
    name: fieldName(row, name),
    value: row[name],
    disabled,
    'aria-invalid': wrong === fieldName(row, name) || undefined,
    onChange: (event: { target: { value: string } }) => change(row.key, { [name]: event.target.value }),
    className: `${SELECT_CLASS} ${CLEAR_OF_BARS} mt-1 w-full sm:mt-0`,
  })
  return (
    <div>
      <div aria-hidden="true" className={`mb-2 hidden gap-3 text-xs text-muted sm:grid ${COLUMNS}`}>
        <span>Name</span>
        <span>Starts</span>
        <span>Ends</span>
        <span>Break</span>
      </div>
      <ul aria-label="Periods and breaks" className="space-y-4 sm:space-y-2">
        {rows.map((row) => (
          <li key={row.key}>
            <div
              role="group"
              aria-label={row.name.trim() || 'Period without a name'}
              className={`grid grid-cols-2 items-end gap-3 border-b border-line pb-4 sm:items-center sm:border-0 sm:pb-0 ${COLUMNS}`}
            >
              <label className="col-span-2 sm:col-span-1">
                <span className={LABEL}>Name</span>
                <input type="text" maxLength={40} autoComplete="off" {...field(row, 'name')} />
              </label>
              <label>
                <span className={LABEL}>Starts</span>
                <input type="time" {...field(row, 'starts_at')} />
              </label>
              <label>
                <span className={LABEL}>Ends</span>
                <input type="time" {...field(row, 'ends_at')} />
              </label>
              <label className="inline-flex min-h-10 items-center gap-2 text-sm text-content">
                <input
                  type="checkbox"
                  checked={row.is_break}
                  disabled={disabled || isUsed(row)}
                  onChange={(event) => change(row.key, { is_break: event.target.checked })}
                  className="size-4 accent-accent"
                />
                <span className="sm:sr-only">Break</span>
              </label>
              <button
                type="button"
                aria-label={`Remove ${row.name.trim() || 'this period'}`}
                disabled={disabled || isUsed(row)}
                onClick={() => onChange(rows.filter((other) => other.key !== row.key))}
                className={`${BUTTON_CLASS} size-10 justify-self-end p-0`}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {rows.some(isUsed) ? (
        <p className="mt-3 text-xs text-muted">
          You can rename a period that a timetable uses or change its times, but not remove it.
        </p>
      ) : null}
      {rows.length < MOST_PERIODS ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...rows, nextPeriod(rows)])}
          className={`${BUTTON_CLASS} mt-4`}
        >
          <Plus aria-hidden="true" className="size-4" />
          Add a period or break
        </button>
      ) : null}
    </div>
  )
}

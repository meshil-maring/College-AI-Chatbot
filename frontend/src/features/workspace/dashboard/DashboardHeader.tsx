/** Greeting, today's date and the current term at the top of a dashboard. */

import { CalendarDays } from 'lucide-react'

export function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function DashboardHeader({
  name,
  description,
  term,
  now = new Date(),
}: {
  /** Joins the greeting once it is known. */
  name?: string
  description: string
  /** Shown beside the date, such as "Semester 3 · Odd Term". */
  term?: string | null
  now?: Date
}) {
  const today = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="ui-eyebrow">Dashboard</p>
        <h1 className="break-words text-page font-bold text-content">
          {greetingFor(now.getHours())}
          {name ? `, ${name}` : ''} <span aria-hidden="true">👋</span>
        </h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
        <CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-accent" />
        <span className="font-semibold text-content">{today}</span>
        {term ? (
          <>
            <span aria-hidden="true" className="h-5 w-px bg-line" />
            <span className="text-content">{term}</span>
          </>
        ) : null}
      </div>
    </header>
  )
}

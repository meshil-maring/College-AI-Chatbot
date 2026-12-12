import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

/** One summary card in the top row of a dashboard: an icon beside its label and value. */
export default function StatCard({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="flex min-w-0 items-center gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-warning-bg text-accent">
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted">{label}</p>
        {children}
      </div>
    </section>
  )
}

import type { ReactNode } from 'react'
import { navigateTo } from '../../lib/navigation.ts'

/** In-app link to a workspace path; keeps a real address for new tabs and copying. */
export default function WorkspaceLink({
  href,
  label,
  className,
  children,
}: {
  href: string
  /** Full accessible name when the visible text alone is ambiguous; it must start with that text. */
  label?: string
  className?: string
  children: ReactNode
}) {
  return (
    <a
      href={href}
      aria-label={label}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
        event.preventDefault()
        navigateTo(href)
      }}
    >
      {children}
    </a>
  )
}

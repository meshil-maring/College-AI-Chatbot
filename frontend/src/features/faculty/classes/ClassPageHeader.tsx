import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import { CLASSES_PATH } from './classRoutes.ts'

/**
 * Heading of one class, section or attendance page, with the way back. It takes
 * focus when the page opens so a page reached from far down the list starts at
 * its top and is announced.
 */
export default function ClassPageHeader({
  eyebrow = 'Faculty workspace',
  title,
  description,
  back = { href: CLASSES_PATH, label: 'My Classes' },
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  back?: { href: string; label: string }
  actions?: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <>
      <WorkspaceLink
        href={back.href}
        className="mb-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-accent hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {back.label}
      </WorkspaceLink>
      <WorkspacePageHeader
        headingRef={heading}
        eyebrow={eyebrow}
        title={title}
        description={description}
        actions={actions}
      />
    </>
  )
}

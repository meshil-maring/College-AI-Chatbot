import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import { CLASSES_PATH } from './classRoutes.ts'

/**
 * Heading of one class or section, with the way back to the list. It takes
 * focus when the page opens so a page reached from far down the list starts at
 * its top and is announced.
 */
export default function ClassPageHeader({ title, description }: { title: string; description?: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <>
      <WorkspaceLink
        href={CLASSES_PATH}
        className="mb-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-accent hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        My Classes
      </WorkspaceLink>
      <WorkspacePageHeader headingRef={heading} eyebrow="Faculty workspace" title={title} description={description} />
    </>
  )
}

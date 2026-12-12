import type { Ref } from 'react'

export default function WorkspacePageHeader({
  title,
  description,
  eyebrow = 'Institution workspace',
  headingRef,
}: {
  title: string
  description?: string
  eyebrow?: string
  /** Lets a page move focus to its heading when it opens. The focus ring stays for controls. */
  headingRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <div className="ui-page-header">
      <div>
        <p className="ui-eyebrow">{eyebrow}</p>
        <h1
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className={`text-page font-bold text-content${headingRef ? ' outline-none!' : ''}`}
        >
          {title}
        </h1>
        {description && <p className="ui-description">{description}</p>}
      </div>
    </div>
  )
}

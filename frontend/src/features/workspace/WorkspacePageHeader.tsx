import type { ReactNode, Ref } from 'react'

export default function WorkspacePageHeader({
  title,
  description,
  eyebrow = 'Institution workspace',
  headingRef,
  actions,
}: {
  title: string
  description?: string
  eyebrow?: string
  /** Lets a page move focus to its heading when it opens. The focus ring stays for controls. */
  headingRef?: Ref<HTMLHeadingElement>
  /** The page's own buttons and links, beside the title. */
  actions?: ReactNode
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
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

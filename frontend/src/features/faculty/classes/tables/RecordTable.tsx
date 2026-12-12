import type { ReactNode } from 'react'

/**
 * Records as a table, or as labelled cards when space is narrow. Cells need a
 * `data-label` matching their column and a single child element.
 */
export default function RecordTable({
  label,
  columns,
  children,
}: {
  label: string
  columns: readonly string[]
  children: ReactNode
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="ui-card-table-region overflow-x-auto rounded-lg border border-line"
    >
      <table className="ui-card-table w-full text-left text-sm">
        <thead className="bg-raised text-xs text-muted">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-4 py-3 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}

export const CELL_CLASS = 'px-4 py-3 align-top'
/** Numbers, dates, badges and buttons stay on one line; cards on narrow screens still wrap. */
export const ONE_LINE_CELL_CLASS = `${CELL_CLASS} whitespace-nowrap`

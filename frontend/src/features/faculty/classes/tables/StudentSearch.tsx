import { Search } from 'lucide-react'
import { SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'

/** Finds students in a list by name or number. */
export default function StudentSearch({ value, onSearch }: { value: string; onSearch: (value: string) => void }) {
  return (
    <label className="relative block w-full sm:max-w-xs">
      <span className="sr-only">Search students</span>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        value={value}
        maxLength={128}
        onChange={(event) => onSearch(event.target.value)}
        placeholder="Search by name or number"
        className={`${SELECT_CLASS} w-full pl-9`}
      />
    </label>
  )
}

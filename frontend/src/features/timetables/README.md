# Timetables

Making the weekly timetable of each class section, shared by administrators (Academic
Setup) and Heads of Department (`/faculty/timetables`). The server decides whose sections
a person may change and finds the clashes; these pages only show what it answers.

| Location      | Responsibility                                                                     |
| ------------- | ---------------------------------------------------------------------------------- |
| `day/`        | Period times, working days, time zone and holidays; read-only for a Head           |
| `sections/`   | The sections with where each timetable stands: draft, published, clashes           |
| `week/`       | One section: the timetable in use, a later one, and the draft of the next          |
| `week/grid/`  | The week as a table, and as a list of periods under each day where space is narrow |
| `week/cell/`  | The dialog that chooses the classes of one period or several in a row              |
| `week/draft/` | Start day, saving, clashes, publishing and discarding                              |

`timetablePlace.ts` names the addresses a workspace gives the pages, so the pages never
know which workspace they are in. The mounts are
`features/admin/academic-setup/timetables/` and `features/faculty/timetables/`.

- **Saving.** A draft is saved as a whole week and the college day as a whole day, each with
  the version that was read. `useVersionedEdit.ts` keeps unsaved changes in memory when the
  page is left, drops them when someone else signs in, and lets the maker choose when another
  person saved meanwhile. Nothing is stored in the browser.
- **Publishing** saves what has changed first. If the server then finds clashes, the saved
  draft stays and the clashes are listed.
- **Clashes** come from the last save. One whose period has changed since is left out until
  the next save looks again.
- **Reads** are renewed on every visit, because teachers, subjects and other sections'
  timetables change on other pages. One change renews all of them (`useTimetableChange.ts`).

The API client is `services/academics/classTimetablesApi.ts` and the contracts are in
`types/timetable/classTimetables.ts`. Attendance and marks do not depend on a timetable.

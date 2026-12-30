# Timetables

Making the weekly timetable of each class section, shared by administrators (Academic
Setup) and Heads of Department (`/faculty/timetables`), and reading one's own classes from
the published ones, shared by teachers and students. The server decides whose sections a
person may change, whose classes they see, and finds the clashes; these pages only show
what it answers.

| Location      | Responsibility                                                                     |
| ------------- | ---------------------------------------------------------------------------------- |
| `day/`        | Period times, working days, time zone and holidays; read-only for a Head           |
| `sections/`   | The sections with where each timetable stands: draft, published, clashes           |
| `week/`       | One section: the timetable in use, a later one, and the draft of the next          |
| `week/grid/`  | The week as a table, and as a list of periods under each day where space is narrow |
| `week/cell/`  | The dialog that chooses the classes of one period or several in a row              |
| `week/draft/` | Start day, saving, clashes, publishing and discarding                              |
| `own/`        | One's own classes: a week at a time, and today's list for the dashboards           |

`timetablePlace.ts` names the addresses a workspace gives the pages, so the pages never
know which workspace they are in. The mounts are
`features/admin/academic-setup/timetables/` and `features/faculty/timetables/`. A Class
In-Charge opens the page of their own section from My Classes, to read only.

`own/` is mounted by `features/faculty/timetables/MyTimetable.tsx`,
`features/student/timetable/` and both dashboards. Each names its viewer: a teacher reads
which section a class is and can mark today's attendance, a student reads who teaches it.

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
- **Today** is the college's own day, as the server says. A page left open overnight is read
  again when it is looked at the next day.
- **Own weeks** come from the server day by day, with holidays and changes of timetable
  already worked out. A class keeps its place in the table even when its period has been
  taken out of the college day since.

The API client is `services/academics/classTimetablesApi.ts` and the contracts are in
`types/timetable/classTimetables.ts`. Attendance and marks do not depend on a timetable.

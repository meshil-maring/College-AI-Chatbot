# Faculty workspace

A faculty member appointed Head of Department also sees `/faculty/transfers`, the
shared `features/transfers/review/` queue for transfers into their department. The
menu item appears only after the server confirms a current appointment. The same
check shows `/faculty/teaching`, the shared `features/teaching/` page where a Head
assigns teaching in their departments and approves or rejects requests for Faculty
from other departments to teach their subjects. It also shows `/faculty/timetables`, where
a Head makes the weekly timetables of their department's sections with the shared
[timetable pages](../timetables/README.md). `timetables/` here holds their addresses, and
My Timetable: every teacher's own week at `/faculty/my-timetable` (`students.read`).

`workspace/FacultyShell.tsx` composes the dashboard, employee profile, My Classes, notices,
shared Learning Resources and shared chatbot. `facultyRoutes.ts` owns direct
links and browser navigation; `facultyNavigation.ts` applies server identity and
permission visibility. Endpoints enforce authorization independently.
`/faculty/resources` mounts `learning-resources/LearningResourcesPage.tsx` with
the same upload/draft controls used by admin and staff; publication stays admin-only.

## Dashboard, profile and notices

`dashboard/FacultyDashboard.tsx` is the default page. It has no API of its own: it shares
the cached reads of the pages it links to, shows only what the member's menu offers, and
keeps its other parts when one read fails. A count that could not be read is shown as
"Unable to load", never as 0. `useWaitingDecisions.ts` counts the transfers and teaching
requests a Head of Department may decide now; nothing is requested for anyone else.
Only classes that are running now count under "You teach".
`TodayPanel.tsx` lists today's classes from the published timetables, each with a link to mark
its attendance. The link is a shortcut: attendance never needs a timetable, so "Your classes"
keeps its own.

`profile/FacultyProfile.tsx` shows the employee profile that administrators keep, with the
member's current responsibilities. It is read-only. Until the `20261212020000` migration is
applied the server returns `responsibilities: null`, and only that section says so.
`notices/FacultyNotices.tsx` lists the published notices of the institution, the same ones
students see.

`shared/facultySource.ts` supplies whose records are read: the identity scope for cache
keys, the institution every response is checked against, and the token. `shared/memberQueries.ts`
owns the profile and notice reads. The dashboard header, cards and panels live in
`features/workspace/dashboard/` and the notice lists in `features/notices/`, shared with students.

## My Classes

`classes/FacultyClasses.tsx` opens the list, one subject class or one section from the
address (`classRoutes.ts`). It needs the `students.read` grant, and the database checks
what the member may open on every read:

| Member                               | Sees                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| Teacher (active assignment, started) | Students of each class they teach                                                            |
| Class In-Charge                      | Their whole section and every subject in it                                                  |
| Head of Department                   | Every section of their programs, and their department's subjects taught in other departments |

A class waiting for approval, or with a later start date, is listed but does not open.
Students placed in the section who have not finished semester registration are shown as
"Not registered yet". A student who left after registering stays listed with their status
but is not counted. Classes from earlier terms stay behind **Show earlier terms**.
Lists show name, register number, university roll number, email and status. A section also
opens its published timetable, which its Class In-Charge can only read.

`classQueries.ts` owns the cached reads. Keys hold the signed-in identity, never the
token, and a result for another institution is refused. Teaching and transfer writes call
`invalidateMyClasses()`. `tables/` holds the shared table, which turns into labelled
cards on narrow screens. The server side is `20261212000000`/`20261212010000` migrations.

## Attendance

`attendance/` belongs to a class of My Classes, so everyone who opens the class sees its
attendance. The database decides on every request what the member may do:

| Member             | May                                                                         |
| ------------------ | --------------------------------------------------------------------------- |
| Teacher            | Mark a class of the last 7 days, and correct or remove it in the same days  |
| Head of Department | Add, correct or remove any class of the term, also after the teacher's days |
| Class In-Charge    | Read                                                                        |

Every class held is saved with its day and a mark for each student: Present, Absent, Late
or On duty. Late and On duty count as attended. A second class on one day is saved as the
next one after the teacher confirms it. A student who joined after that day may be left
without a mark, and classes before they joined are not counted against them. Below 75% is
pointed out and blocks nothing. The 7 days, the 75% and "today" come from the server.

| Folder      | Holds                                                                             |
| ----------- | --------------------------------------------------------------------------------- |
| `register/` | The class's attendance: classes held, and each student's share                    |
| `mark/`     | Marking a new class. Marks not saved yet are kept in memory when the page is left |
| `marked/`   | One class held: its marks, corrections with their history, and removal            |
| `sheet/`    | The list of students with a choice of marks, shared by both                       |

`useAttendanceChange.ts` sends one change at a time, reads the class again afterwards and
still reports the result when the member has left the page. A change carries the version
it was made on, so nobody saves over a correction they have not seen. The wording and the
share shown to students as well live in `features/attendance/`. The server side is the
`20261212030000`, `20261212040000` and `20261212050000` migrations.

## Marks

`marks/` holds the class tests, assignments and practicals of a class of My Classes. Final
results, grades and averages over a semester are not part of it. The database decides on
every request what the member may do:

| Member             | May                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------- |
| Teacher            | Add a test, enter and publish its marks, and correct or remove it for 7 days after that |
| Head of Department | Read every test, and correct or remove a published one at any time                      |
| Class In-Charge    | Read                                                                                    |

A test is a draft until its teacher publishes it, and students see nothing of a draft.
Publishing needs a mark or an absence for everyone who had joined the class by that day,
and it cannot be taken back; every later correction is listed with who made it. An absence
counts as 0. A student's total is the plain sum of their published marks. The class average
leaves out absent students and is for staff only. A pass mark is optional, points out marks
below it and blocks nothing. The AI Assistant never reads marks.

| Folder      | Holds                                                                              |
| ----------- | ---------------------------------------------------------------------------------- |
| `overview/` | The class's marks: its tests with where each one stands, and each student's total  |
| `details/`  | The name, kind, day, maximum and pass mark, for a new test and for changing one    |
| `entry/`    | One test: entering, publishing and correcting marks, reading them, and removing it |

`entry/scoreEntry.ts` turns what is typed into marks; only the ones that differ are sent,
with the version they were made on. Marks not saved yet are kept in memory when the page is
left (`useEntries.ts`), never on the device. Publishing saves them first. How a mark is shown
to students as well lives in `features/marks/`. The server side is
the `20261230000000`, `20261230010000` and `20261230020000` migrations.

## Shared by attendance and marks

`shared/` holds what both use: `useClassChange.ts` sends one change at a time and reads the
class again afterwards, `SaveBar.tsx` stays in view under a long list, `ConfirmDialog.tsx`
asks before something that cannot be taken back, `CorrectionHistory.tsx` lists corrections,
and `useUnsavedWarning.ts` warns before the browser is closed.

## Removed workflows

The former teaching assignments, academic responsibilities, student rosters,
attendance, assessment and package workflows have been removed. The attendance and marks
above are new and read none of the retired tables. The former dashboard and its test
were deleted at the owner's request on 2026-12-12; the current dashboard is new and
reads none of the retired APIs. See the [removal record](../../../../docs/retirements/academic-setup/README.md).

Keep the overview in `dashboard/`, profile UI in `profile/`, class lists in `classes/`,
attendance in `attendance/`, class tests and their marks in `marks/`, shell/routes in
`workspace/`, and automated tests adjacent to the workflow. Keep each folder within 15 maintained files and each code file
within 250 physical lines. `npm run check:structure` enforces both limits and
rejects active imports into retained legacy source. Preserve server-authoritative
identity, cancellation, session handling and tenant boundaries when moving code.

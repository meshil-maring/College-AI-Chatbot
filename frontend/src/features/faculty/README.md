# Faculty workspace

A faculty member appointed Head of Department also sees `/faculty/transfers`, the
shared `features/transfers/review/` queue for transfers into their department. The
menu item appears only after the server confirms a current appointment. The same
check shows `/faculty/teaching`, the shared `features/teaching/` page where a Head
assigns teaching in their departments and approves or rejects requests for Faculty
from other departments to teach their subjects.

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
Lists show name, register number, university roll number, email and status.

`classQueries.ts` owns the cached reads. Keys hold the signed-in identity, never the
token, and a result for another institution is refused. Teaching and transfer writes call
`invalidateMyClasses()`. `tables/` holds the shared table, which turns into labelled
cards on narrow screens. The server side is `20261212000000`/`20261212010000` migrations.

## Removed workflows

The former teaching assignments, academic responsibilities, student rosters,
attendance, assessment and package workflows have been removed. Attendance and marks
are not available yet. The former dashboard and its test were deleted at the owner's
request on 2026-12-12; the current dashboard is new and reads none of the retired APIs.
See the [removal record](../../../../docs/retirements/academic-setup/README.md).

Keep the overview in `dashboard/`, profile UI in `profile/`, class lists in `classes/`,
shell/routes in `workspace/`, and tests adjacent to the workflow. Keep each folder within 15 maintained files and each code file
within 250 physical lines. `npm run check:structure` enforces both limits and
rejects active imports into retained legacy source. Preserve server-authoritative
identity, cancellation, session handling and tenant boundaries when moving code.

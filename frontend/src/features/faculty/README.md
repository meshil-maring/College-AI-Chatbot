# Faculty workspace

A faculty member appointed Head of Department also sees `/faculty/transfers`, the
shared `features/transfers/review/` queue for transfers into their department. The
menu item appears only after the server confirms a current appointment. The same
check shows `/faculty/teaching`, the shared `features/teaching/` page where a Head
assigns teaching in their departments and approves or rejects requests for Faculty
from other departments to teach their subjects.

`workspace/FacultyShell.tsx` composes the identity profile, My Classes, existing notices
placeholder, shared Learning Resources and shared chatbot. `facultyRoutes.ts` owns direct
links and browser navigation; `facultyNavigation.ts` applies server identity and
permission visibility. Endpoints enforce authorization independently.
`/faculty/resources` mounts `learning-resources/LearningResourcesPage.tsx` with
the same upload/draft controls used by admin and staff; publication stays admin-only.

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
are not available yet. The former dashboard source
and its historical test remain at the owner's request and are disconnected from
the shell. See the [removal record](../../../../docs/retirements/academic-setup/README.md).

Keep profile UI in `profile/`, class lists in `classes/`, shell/routes in `workspace/`,
and tests adjacent to the workflow. Keep each folder within 15 maintained files and each code file
within 250 physical lines. `npm run check:structure` enforces both limits and
rejects active imports into retained legacy source. Preserve server-authoritative
identity, cancellation, session handling and tenant boundaries when moving code.

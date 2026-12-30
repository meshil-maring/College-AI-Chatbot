# Student information workspace

| Folder                       | Current responsibility                                                          |
| ---------------------------- | ------------------------------------------------------------------------------- |
| `workspace/`                 | Shell, navigation, approval/inactive-account gates and session lifecycle        |
| `dashboard/`                 | Default overview: program, term, attendance, marks, notices, requests           |
| `profile/`                   | Read-only identity profile using `GET /students/me/profile`                     |
| `registration/`              | Assigned semesters, complete subject options and atomic course registration     |
| `timetable/`                 | The student's own classes, week by week, from the published timetable           |
| `attendance/`                | The student's own share and marks in each subject, by term                      |
| `marks/`                     | The student's own published marks and total in each subject, by term            |
| `transfer/`                  | Current placement, section/program transfer requests, cancellation and history  |
| `notices/`, `resources/`     | Published institution information; the notice lists live in `features/notices/` |
| `shared/`                    | Resource loading, access-denial context, section UI and formatting              |
| `integration/`, `__tests__/` | Information journeys, navigation and fixture support                            |

The shell loads account approval once and reuses the same identity result on the
profile page. Pending, rejected and inactive accounts cannot mount student views.
The shared ChatShell owns the assistant, and AuthProvider owns session lifecycle.
The resources page also uses the shared Ask AI eligibility button and resource
chat view. Its metadata API still exposes no file/storage fields or downloads.

The former attendance, results and subject-package pages have been removed; the current
My Timetable, Attendance and My Marks pages are new and read none of the retired APIs. The former
academic dashboard and `shared/AcademicContextCard.tsx` were deleted on
2026-11-22. See the [removal record](../../../../docs/retirements/academic-setup/README.md).

The dashboard is the default student view. It reads only existing student APIs:
semester registrations (program, batch, section, term and progress), own attendance and
latest marks (the running term, otherwise the latest), today's classes, notices (three newest),
and own transfer requests (open ones). Each read runs only with its grant and shares the query
cache of the full page it links to. CGPA and deadlines have no student API yet,
so they show "Coming soon" instead of numbers. Faculty have their own dashboard, built
from the same header, cards and panels in `features/workspace/dashboard/`; staff have none.

The My Timetable page shows the classes of the subjects the student registered for, a week at
a time, with the [shared timetable pages](../timetables/README.md). It uses the same grant as
attendance, and registering refreshes it.

The Attendance page lists every subject the student registered for, with the classes they
were marked in. The server counts, decides what is below the minimum and returns only the
signed-in student's marks; teachers' names are not sent. A subject left behind by moving to
another section stays listed, without a warning. It uses the `registration.own.read` grant,
because attendance follows from the registered subjects, and registering refreshes it.

The My Marks page lists the published marks of class tests, assignments and practicals with
the total the server added up. An absence is shown as one and counts as 0. Drafts, the class
average and anything about classmates never reach the browser, and final results are not part
of it. The dashboard shows the four marks published last in the same term, from the same read.
It uses the same grant as attendance, and registering refreshes it.

`shared/subjectTerms.ts` and `shared/TermSections.tsx` group both pages by term.
`shared/useStudentSource.ts` names the signed-in student for these reads, and
`shared/useAccessDenial.ts` lets the shell close when the server refuses the account.

The replacement Semester Registration page uses the additive academic workspace
and its own API, never retired package endpoints. Its query factories include the
session generation, user, role, institution and sorted permission scope; keyed
sessions discard drafts and ignore late mutations after identity replacement.
Students need registration.own.read/manage grants, approval and an administrator
section assignment. Complete selections include common required subjects and all
subjects in exactly one option per group. Registered subject snapshots remain
visible after confirmation. Backend and SQL enforce every enrollment rule.

Keep information transport in `services/students/` and registration transport in
`services/academics/`; contracts live in `types/student.ts` and
`types/semesterRegistration.ts`. Keep state
in feature hooks and rendering in components. Preserve identity scopes, access
denials, retries, query lifetime and server-authoritative permissions. Keep tests
adjacent, fixture setup in `__tests__/`, files within 250 physical lines and
folders within 15 direct files. `check:structure` also rejects active imports into
retained legacy source; those files remain subject to maintenance limits.

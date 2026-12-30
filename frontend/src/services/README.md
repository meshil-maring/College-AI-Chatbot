# Frontend services

Keep API clients, transport helpers and tests in the owning domain. The services
root contains this guide and domain folders. Update callers, contracts and test
mocks together when moving code.

| Folder          | Responsibility                                                                           |
| --------------- | ---------------------------------------------------------------------------------------- |
| `admin/`        | Account approvals, institution identity, knowledge, communication and permissions        |
| `academics/`    | Curriculum choices, registration, teaching, My Classes, attendance, marks and timetables |
| `auth/`         | Authentication, session operations and development authentication status                 |
| `chat/`         | Authenticated conversations and public institution chat                                  |
| `invitations/`  | Administrator and staff/faculty account invitations                                      |
| `knowledge/`    | Shared learning resource library, drafts, staged file uploads, indexing retry and review |
| `members/`      | The signed-in Faculty member's own profile and the institution's notices                 |
| `platform/`     | Institutions, administrator lifecycle and audit                                          |
| `registration/` | Institution lookup, account registration and onboarding                                  |
| `shared/`       | Session-expiry events                                                                    |
| `students/`     | Identity profile, notices and resources                                                  |

`admin/academics.ts` owns department, degree-program, academic-year, dated-semester,
course, program-course, offering and section reads/writes. Department/program
and calendar DELETE transport also lives here; their RPCs reject active and
inactive dependencies before removing an unused record. Descendant
`institution_id` values are server-derived API context. The former faculty assignment,
attendance, results and academic package clients remain removed. Do not reconnect retained legacy
screens to retired endpoints; see the [removal record](../../../docs/retirements/academic-setup/README.md).

`admin/academicStructure.ts` owns the additive program-semester, curriculum-version,
curriculum-subject, admission-cohort, academic-section and academic-offering API.
Its contracts live in `types/academicStructure.ts`. It uses the same authenticated
transport, session-expiry events and server-selected tenant context.
Class-section deletion uses this client and the narrow calendar/section RPC;
student assignments and active/inactive offerings block deletion on the server.

`academics/semesterRegistration.ts` owns the additive administrator option-group
and assignment endpoints and student own-semester reads/completion. It reuses the
authenticated transport with cancellation and token-scoped expiry. Its contracts
live in `types/semesterRegistration.ts`; all tenant and ownership context comes
from the server rather than student write bodies.

`academics/myClassesApi.ts` reads the signed-in Faculty member's classes, one class
and one section. It is read-only, sends only record IDs and keeps its contracts in
`types/faculty/myClasses.ts`; the server decides what the member may open.

`academics/classAttendanceApi.ts` reads, marks, corrects and removes the classes held for
one of those classes. `academics/myAttendanceApi.ts` reads the signed-in student's own
attendance and names no student. Contracts for both live in `types/attendance.ts`. These
are new endpoints, not the retired attendance client.

`academics/classTimetablesApi.ts` reads and saves the college day, its holidays and the
weekly timetable of a section, for administrators and Heads of Department. Every save sends
the version that was read. Contracts live in `types/timetable/classTimetables.ts`.
`academics/myTimetableApi.ts` reads one week of the signed-in student's or teacher's own
classes and names no person (`types/timetable/ownTimetable.ts`).

`members/memberApi.ts` reads the signed-in Faculty member's own employee profile
(`types/faculty/ownProfile.ts`) and published notices. Both are read-only and name
no member or institution; the server takes them from the session.

Keep each folder within 15 direct maintained files and each source/test file
within 250 physical lines. `npm run check:structure` checks both service limits.
Client modules depend on contracts and shared infrastructure, never feature UI.
Keep tokens opaque, authorization on the server and session-expiry behavior
consistent across clients.

`knowledge/resources.ts` uses the established authenticated transport in
`admin/http.ts`, including token-scoped expiry and optional read cancellation.
It targets the shared knowledge API; no admin route is opened to other roles.

`chat/publicChat.ts` sends the narrow anonymous contract without browser credentials.
Its deadline covers response-body parsing as well as fetch. Safe error types retain
bounded Retry-After metadata for explicit retry controls; no automatic write retry
or authenticated recovery request is added to public chat.

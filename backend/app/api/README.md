# Backend API routers

Follow the shared [backend structure rules](../../STRUCTURE.md).

Routers are grouped by feature, matching the organization of
[backend services](../services/README.md). Moving a router does not change its
URL prefix, permissions or request/response models.

| Package | Router modules |
| --- | --- |
| `academics/` | `academic_setup.py`: five-entity API (departments, programs, academic years, semesters, courses); `academic_structure.py`: versioned curricula, program semesters, cohorts, class sections and offerings; `teaching_assignments.py`: `/teaching-assignments` for administrators and Heads of Department; `my_classes.py`: `/my-classes` reads for Faculty; `class_attendance.py`: attendance of one of those classes, and a student's own; `class_assessments.py`: marks of one of those classes, and a student's own; `class_timetables.py`: the college day, each section's timetable, and one's own week |
| `admin/` | `admin.py` assembles feature routers; see the [Admin API guide](admin/README.md). `student_onboarding.py` provisions students, sends setup links, exposes the directory, and routes permission-checked profile management |
| `ai/` | `conversations.py`, `chat_turns.py` (authenticated read-only recovery status) |
| `auth/` | Core auth feature routers, student login, registration and development tools; see the [Auth API guide](auth/README.md) |
| `email/` | `mailgun_webhooks.py` |
| `invitations/` | `admin_invitations.py`, `student_onboarding.py`, `super_admin_registration.py` |
| `knowledge/` | `ingestion.py`; `resources.py` shared library/draft/review; `resource_uploads.py` staged uploads and indexing retries |
| `members/` | `members.py`: `/members/me` reads for Faculty: their own profile and the institution's notices |
| `platform/` | `institutions.py`, `organizations.py`; `platform.py` assembles institution, invitation and audit routes with shared `dependencies.py` |
| `students/` | `students.py`, `student_notifications.py` |

`POST /admin/students/onboarding-invitations/review` lets institution admins
check registration identifiers before creating an invitation. Student and
invitation details stay institution-scoped; an email conflict outside the
institution is reported without exposing that account's details. Account details
are shown only for matching student records within the institution.
`GET /admin/students/directory` requires `students.read` and returns paginated
tenant-scoped student profiles plus pending setup invitations. Account sign-in
timestamps and Course, Branch, Batch and Section fields come from server-side
records; conflict history and phone numbers are not inferred or exposed.
`PATCH /admin/students/{student_id}` edits name and registration identifiers;
email remains read-only until a verified email-change workflow exists.
`POST .../{student_id}/deactivate` and `/reactivate` require `students.update`
and preserve account history. `DELETE /admin/students/{student_id}` requires
`students.delete` and succeeds only when no records reference the profile; it
audits the removal and retains the underlying Auth identity.

`app/main.py` creates the application and uses `core/application_routes.py` to
register feature routers explicitly. The replacement academic router enforces
institution-admin scope and entity permissions independently. Faculty teaching
routers remain retired. `auth/identity.py` owns account identity bootstrap;
`ai/public_contract.py` owns the public chat response documentation.

`DELETE /admin/academic-setup/departments/{record_id}` deletes only unused
departments. It requires the exact institution-admin department-management grant;
active or inactive dependencies return `409 DEPARTMENT_IN_USE`.
`DELETE /admin/academic-setup/programs/{record_id}` uses the same grant and
returns `409 PROGRAM_IN_USE` for linked records.
DELETE on `/admin/academic-setup/academic_years/{record_id}` and
`/admin/academic-setup/semesters/{record_id}` requires their respective manage
grants. `/admin/academic-structure/academic_sections/{record_id}` requires
`courses.manage`. All require exact institution-admin scope. Current periods
return `409 ACADEMIC_CURRENT_PERIOD`; links return entity-specific `*_IN_USE`
conflicts.

`academics/semester_registration.py` exposes administrator option groups and
section assignment under `/admin/academic-registration`, plus owner-scoped reads
and completion under `/students/me/semester-registrations`. It uses independent
student registration grants and never restores retired package routes.

`academics/my_classes.py` gives Faculty with `students.read` their own classes
(`GET /my-classes`), one subject class (`/my-classes/{offering_id}`) and one whole
section (`/my-classes/sections/{section_id}`) with their student lists. The database
opens a class for its teacher, the section's Class In-Charge and the department's
Head; every other class returns `404 CLASS_NOT_FOUND`.

`academics/class_attendance.py` keeps the attendance of one of those classes under
`/my-classes/{offering_id}/attendance`: `GET` reads the classes held and each student's
share, `POST` marks a class, and `GET`, `PATCH` and `DELETE` on `/{session_id}` read,
correct and remove one. Changes carry the version they were made on; a newer one returns
`409 ATTENDANCE_CHANGED`. `GET /my-attendance` and `/my-attendance/{offering_id}` read the
signed-in student's own attendance with `registration.own.read` and name no student.
Reads return `503 ATTENDANCE_NOT_INSTALLED` until the `20261212030000`–`20261212050000`
database updates are applied.

`academics/class_assessments.py` keeps the tests, assignments and practicals of one of those
classes under `/my-classes/{offering_id}/assessments`: `GET` lists them with each student's
total, `POST` adds a draft, and `GET`, `PATCH` and `DELETE` on `/{assessment_id}` read, change
and remove one. `PATCH .../marks` saves the marks that change (a number, `"absent"`, or `null`
to take one back) and `POST .../publish` shows them to the students. Changes carry the version
they were made on; a newer one returns `409 MARKS_CHANGED`. `GET /my-marks` reads the signed-in
student's own published marks with `registration.own.read` and carries nothing about the rest
of the class. Everything returns `503 MARKS_NOT_INSTALLED` until the
`20261230000000`–`20261230020000` database updates are applied.

`academics/class_timetables.py` keeps the college day and each section's weekly timetable.
`GET /college-schedule` reads the period times, working days, time zone and holidays; `PUT`
saves them and `POST`/`DELETE` under `/college-schedule/holidays` change the holidays, with
`courses.manage`. `GET /class-timetables` lists the sections an administrator or Head of
Department makes timetables for. `/class-timetables/{section_id}` reads one with its clashes,
`PUT .../draft` saves the whole week as a draft, `POST .../publish` shows it from its start day
and `DELETE .../{timetable_id}` discards a draft or withdraws one that has not begun. Changes
carry the version they were made on; a newer one returns `409 TIMETABLE_CHANGED`, and clashes
that stop publishing return `409 TIMETABLE_CLASHES`. `GET /my-timetable` (students,
`registration.own.read`) and `GET /my-timetable/teaching` (Faculty, `students.read`) read the
week of `?day=`, or this week. Everything returns `503 TIMETABLE_NOT_INSTALLED` until the
`20261231000000`–`20261231040000` database updates are applied.

`members/members.py` gives Faculty their own employee profile with current
responsibilities (`GET /members/me/profile`, needs `profile.own.read`) and the
institution's published notices (`GET /members/me/notices?limit=`, needs
`notices.read`, at most 20). The guards pin the member and institution, so no
request names either. `responsibilities` is `null` until the database update
`20261212020000` is applied; the rest of the profile works without it.

Platform leaf routers carry `/platform` on their own route templates, just as
admin leaves carry `/admin`. The central permission dependencies inspect these
templates and deny any operation without an explicit method/path policy.

```python
from app.api.admin.admin import router as admin_router
from app.api.students import students as students_api
```

Use full module paths for test patches, for example
`patch("app.api.students.students.student_data.get_own_profile")`.
Package `__init__.py` files do not eagerly import routers. Keep existing
function-local imports where they defer dependencies.

Add new routers to the appropriate feature package and register them in
`app/main.py` or their parent router. Keep endpoint orchestration here,
business logic in services, and database access in repositories.
Historical phase reports and evidence snapshots may refer to the previous
flat module paths; Git history retains those versions.

The [learning-resource contract](../../../docs/architecture/ai-chatbot/API.md)
defines the shared `/knowledge` endpoints. These use institution-role dependencies
and service-only SQL writers that recheck exact grants, ownership and review state.

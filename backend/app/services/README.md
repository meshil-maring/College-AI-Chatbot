# Backend services

Follow the shared [backend structure rules](../../STRUCTURE.md).

`academics/semester_registration.py` owns curriculum option groups, administrator
section assignment and student whole-option registration. It preserves exact
institution grants, account approval and ownership; SQL commands atomically
enroll required and selected subjects and check offerings and capacity.

`academics/student_transfers.py` authorizes student section/program transfer
requests, administrator and Head of Department decisions, and HOD appointments
(several equal heads per department; one head may lead several departments).
Students act only on their own placement; SQL re-derives reviewer scope and
atomically reassigns the current-term registration on approval.

`academics/teaching_assignments.py` serves administrators and Heads of Department
from one set of routes. The SQL functions decide who is acting: administrators
manage all teaching, a current HOD assigns within the departments they head, and
teaching outside a teacher's departments waits for the subject department's Head
(or an administrator when that department has no other head).

`academics/my_classes.py` reads the classes and student lists a Faculty member may
open: those they teach now, their section as Class In-Charge, and those of a
department they currently head. SQL re-derives that access on every read and
reports anything else as not found.

`academics/class_attendance.py` marks, corrects and removes the classes held for one of
those classes, and reads a student's own attendance. SQL decides who may write and for
which days (the teacher for 7 days, the department's Head at any time in the term),
which students need a mark, what counts as attended and what is below 75%. Every
change is kept with its author, the mark before it, and an audit entry.

`academics/class_assessments.py` adds, marks, publishes, corrects and removes the tests,
assignments and practicals of one of those classes, and reads a student's own marks. SQL
decides who may write (the teacher until 7 days after publishing, then the department's Head),
adds up every total with an absence as 0, and shows a student only published marks. Marks are
never given to the AI Assistant.

`academics/class_timetables.py` keeps the college day and each section's weekly timetable, and
reads a teacher's or a student's own week. SQL decides who may change one (an administrator with
Academic Setup access, or the Head of the section's department), finds the clashes that stop
publishing, and works out the classes of each day from the timetables, holidays, term dates and
teaching assignments. "Today" is the day in the college's time zone here; other features still
count days in UTC. Attendance never needs a timetable, and the AI Assistant never reads one.

Services are grouped by feature. API routers call these modules; repositories
continue to own database access and schemas continue to own request/response types.

| Package | Related services |
| --- | --- |
| `academics/` | Export-aligned foundation, dated-semester, course, curriculum-link, offering and section setup |
| `admin/` | Student account approvals, dashboard, documents, FAQs, memberships, Staff/Faculty invitations and resends (`member_invitations.py`), employee profiles and additional departments (`member_profiles.py`), account status including suspension (`member_status.py`), Class In-Charge and Subject Coordinator (`member_responsibilities.py`), administrators, their access areas and the Owner (`institution_admins.py`), per-member account history from the audit log (`member_history.py`) and notices |
| `ai/` | Authenticated/public chat, conversation history and intent, context, generation, privacy safeguards and query rewriting |
| `auth/` | Sign-in, sessions, account registration, authorization, RBAC and shared request-abuse controls |
| `email/` | SMTP/Mailgun delivery, templates, encrypted outbox, worker and Mailgun webhooks |
| `invitations/` | Platform/admin invitations, student onboarding links, invitation abuse controls and account acceptance/recovery |
| `knowledge/` | Document pipeline, copies of FAQ texts (`canonical_text.py`) and audience-aware retrieval; `resources/` owns drafts, review, staged uploads, legacy adapters and answer/history policy |
| `members/` | A Faculty member's own profile (`own_profile.py`): the administrator's profile read for the signed-in member, plus their name, email and current responsibilities |
| `platform/` | Institutions, organizations, tenancy and staff/faculty onboarding |
| `students/` | Account identity profiles and permission-checked directory mutations, notices, notifications and resources |

`students/student_notices.py` lists published notices for students, after checking
their student record, and for Faculty through `get_member_notices`, whose route
guard pins the institution. Both see the same notices. `admin/admin_notices.py`
publishes them: that sets the date they are sorted by, unpublishing makes a notice
a draft again, and neither copies it into the AI Assistant's sources.

`admin/admin_faq.py` publishes FAQs, which does copy their text into those sources,
through `knowledge/canonical_text.py`. The old copy goes before anything changes;
an FAQ is marked as published last, and only if nobody changed it during the copy.
A failed or outdated copy therefore leaves a draft that the assistant does not know.

`students/student_directory.py` reads the institution-admin directory with
server-validated `students.read` permission and tenant-scoped academic placement.
`students/student_management.py` requires server-validated `students.update` or
`students.delete` grants, delegates atomic audited mutations to the repository,
and maps database conflicts without exposing internal details. Placement changes
also require `courses.manage` and reuse the guarded semester-assignment RPC.

`email/email_delivery.py` preserves the shared provider API and safe workflow
delivery. `contracts.py`, `capture.py`, `production.py`, `smtp_transport.py` and
`mailgun_transport.py` own contracts, capture, retries and provider I/O.
`invitation_messages.py` renders admin/staff/faculty invitations; `templates.py`
provides escaped HTML and reusable transactional content. See the
[SMTP setup guide](../../../docs/architecture/email-delivery.md).

`invitations/student_onboarding.py` reviews matching student accounts and
pending setup invitations within the acting administrator's institution.
`student_onboarding_management.py` provides scoped edits and cancellation for
pending invites. Authenticated administrators with `students.update` may correct
a pending invitation email before setup starts; the change rotates the one-time
token and sends a replacement link. Setup claims prevent an in-flight signup
from racing that update. Registered account emails remain outside this workflow.

Import from the feature package explicitly:

```python
from app.services.admin import admin_academics
from app.services.auth.authorization import effective_authorization
```

Package `__init__.py` files do not eagerly import services. Keep imports explicit
and retain existing function-local imports where they defer circular dependencies.
Use the full module path in mock targets as well, for example
`patch("app.services.admin.admin_academics.get_admin_client")`.

`auth/student_registration.py` creates a student account;
`admin/admin_academics.py` retains its established import path for account
approval and atomic role provisioning. It contains no academic setup workflow.
`auth/authorization.py` coordinates account scope resolution with
`scope_types.py`, `scope_policy.py` and `scope_lifecycle.py`.

`academics/academic_setup.py` coordinates the eight export-aligned entities.
`academics/authorization.py` enforces exact institution-admin permission provenance
and tenant/organization lifecycle. `parent_validation.py` checks active ancestry,
semester dates and matching curriculum links. `database_errors.py` maps database
errors to safe responses. Repositories derive tenant scope through parent joins;
Creation and edits use the atomic, audited `manage_academic_master_record` RPC.
Unused department/program deletion uses `delete_unused_academic_department` and
`delete_unused_academic_program`, sharing exact scoped grants, lifecycle checks
and response validation. Any foreign-key consumer, active or inactive, blocks
deletion; conflicts expose safe labels without database text.
Academic-year/semester deletion and `academic_structure.delete_section` use the
allowlisted `delete_unused_academic_calendar_record` RPC. Shared deletion error
translation preserves safe conflict labels. Current years/semesters are protected
both before the RPC and atomically in SQL; student links block section deletion.
The former attendance, results, academic packages, enrollment and teaching workflows
remain retired. Chat continues to refuse private academic record requests.

`academics/academic_structure.py` coordinates the additive workspace entities.
It reuses exact scoped authorization and safe database-error translation, and
delegates writes to `manage_academic_structure_record`. Database constraints and
triggers enforce publication, immutable cohort assignments, active ancestry and
deactivation guards. The service never fabricates enrolled student counts.

Add new services to the appropriate feature package. The services root contains
only this guide and its package marker. Historical phase reports and evidence
snapshots may refer to the former flat module paths; use Git history to inspect
those versions.

`ai/chat_support/resource_scope.py` resolves immutable conversation context,
rechecks resource eligibility, binds answer policy and validates restored
provenance. Ordinary conversations retain their existing institution-wide scope.

`knowledge/resources/operations.py` coordinates atomic SQL readers/writers and
safe error mapping. `uploads.py` validates files and reuses the existing indexing
pipeline without publishing. `legacy.py` stages old admin upload routes;
`policy.py` verifies answer/history provenance, and `public_chat.py` rechecks the
public corpus around the existing stateless processor. Schema absence fails closed.

`knowledge/evidence_selection.py` expands metadata-heavy retrieval within the
same authorized document version. It retains a complete authority/cover passage
and returns substantive sections within the original context limit. Generation
treats document instructions as data and preserves sample/draft qualifications.

`ai/turns/workflow.py` claims stable signed-in requests before provider work and
replays completed receipts. `operations.py` owns safe RPC error translation and
atomic completion payloads. `chat_support/answers.py` retains legacy persistence
for unkeyed callers; keyed turns persist all answer records in one SQL transaction.

`ai/chat_support/published_faqs.py` finds close published FAQs for messages that
intent classification would answer without searching. Both chats authorize the
result and fall back to their earlier reply; see
[published FAQs come first](../../../docs/architecture/ai-chatbot/WORKFLOWS.md#published-faqs-come-first).
`ai/public_answers.py` bounds, checks and projects what an anonymous visitor may
read in an answer.

`ai/chat_support/history_sources.py` batches citation restoration for history API
reads. A policy change redacts the affected answer and dependent tail; unavailable
resource context also removes its questions. Internal generation history skips
presentation enrichment. Missing or failed citation schema returns a safe 503.

`ai/generation_format.py` validates the provider's separate Markdown answer and
selected source positions. Quotes and provenance come from the authorized
retrieved chunks. The provider request uses a strict JSON schema with source
numbers constrained to those chunks and matching labels in the prompt. The
configured model must support OpenRouter's [structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs).
Unknown positions, missing evidence and malformed/truncated
JSON fail safely; retrieved context is never automatically presented as cited.
`generation_prompt.py` renders context shared by the provider and diagnostics.
The stateless public projector retains its internal-marker compatibility path;
the generation service supplies validated markers and projection strips them.
Signed-in answers use explicit references directly. Source-card quotes use the
same whitespace normalization for live and restored PDF evidence.
`generation_qualification.py` preserves explicit sample/nonofficial authority
declarations for the exact cited document version. It adds a deterministic
caveat and cites the declaration itself, even when the model selects only a
substantive section. Ordinary mentions of drafts do not trigger that behavior.

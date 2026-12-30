# Backend schemas

Follow the shared [backend structure rules](../../STRUCTURE.md).

`academics/semester_registration.py` defines strict complete-option drafts,
administrator assignments and student selections. Student completion accepts
only option IDs; client-supplied identity and individual subject lists are rejected.

`academics/class_attendance.py` defines the marks of a new class (day, which class of
that day, one mark for each student) and corrections, which name the version they were
made on and only the marks that change.

`academics/class_assessments.py` defines an assessment (name, kind, day, maximum and an
optional pass mark) and the marks that change: a number of at most two decimals, `"absent"`,
or null to take one back.

`academics/class_timetables.py` defines the college day (periods that do not overlap, working
days, time zone), a holiday, and a section's draft week: one entry for each subject in a period,
with its room and whether it is for a part of the section.

Pydantic request, response and domain models are grouped by feature, matching
the API and service layout. Model definitions, validators, field names, defaults
and serialization rules stay in their existing modules.

| Package | Schema modules |
| --- | --- |
| `academics/` | `academic_setup.py`: existing contracts; `academic_structure.py`: strict create/update contracts for program semesters, curricula, cohorts, academic sections and offerings; `teaching_assignments.py`: assign and decision bodies; `class_attendance.py`: marks of a class and corrections; `class_assessments.py`: assessments and their marks; `class_timetables.py`: the college day, holidays and a section's week |
| `admin/` | `admin.py`, `admin_dashboard.py`, `admin_memberships.py`, `member_invitations.py`, `member_profiles.py` (employee profile and account history contracts), `member_responsibilities.py`, `institution_admins.py` |
| `ai/` | `chat.py`, `chat_turns.py`, `chat_response.py`, `citation.py`, `conversation.py`, `generation.py`, `session.py` |
| `auth/` | `auth.py`, `student_auth.py`, `users.py`, `phase81.py` (scoped permission requests) |
| `invitations/` | `admin_invitations.py`, `student_onboarding.py`, `student_onboarding_management.py`, `super_admin_registration.py` |
| `knowledge/` | `ingestion.py`, `retrieval.py`; `resources.py` defines strict audience/draft/review inputs and safe resource/revision/file projections |
| `members/` | `own_profile.py` (a member's own employee profile, name, email and current responsibilities) |
| `platform/` | `platform.py`, `tenancy.py` |
| `students/` | `student_directory.py`, `student_notices.py`, `student_notifications.py`, `student_profile.py`, `student_resources.py` |

`invitations/student_onboarding.py` also defines the identity-review contract,
including account approval/status and ever-signed-in metadata.
`students/student_directory.py` defines paginated directory rows, academic
placement, real sign-in state, summary counts, available program filters and
strict identity/placement mutation contracts. Email changes are intentionally
not part of the admin profile-update model. Authenticated pending-invitation
email corrections use the separate `invitations/student_onboarding_management.py`
contract and are blocked after account setup starts.

Import models from their owning modules explicitly:

```python
from app.schemas.auth.auth import AuthRequest
from app.schemas.ai.generation import RetrievedChunk
from app.schemas.students.student_profile import StudentProfile
```

Package `__init__.py` files do not eagerly import models. This keeps feature
boundaries visible and avoids circular imports or loading unrelated contracts.
Add new models to their owning feature rather than to the schemas root.

Shared contracts have one implementation. Reuse the owning feature's models
instead of copying them into another package. Student profiles contain account
identity fields. Replacement setup contracts distinguish degree programs from
subjects; participation and teaching schemas remain retired.

`ai/generation.py` defines the generated-answer `AIResponse` and preserves
canonical imports for prompt inputs owned by `ai/generation_context.py`.
Generated multiline answers retain Markdown line breaks and indentation;
`ai/conversation.py` defines the persisted-response `AIResponse`. Their existing
module ownership keeps these distinct contracts unambiguous.
`ai/resource_context.py` defines the safe source/title/availability contract used
by chat responses and conversation summaries; internal policy stamps stay private.
`MessageSummary.sources` reuses `StructuredSource` for restored citation cards;
empty source lists preserve uncited and legacy message compatibility.

API routes, services, repositories and tests use the same canonical model paths.
When changing a contract, check validation/serialization and the resulting
OpenAPI request/response schemas. Historical phase reports and evidence snapshots
may refer to former flat paths; Git history retains those versions.

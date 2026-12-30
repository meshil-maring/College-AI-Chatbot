# Backend repositories

Follow the shared [backend structure rules](../../STRUCTURE.md).

`academics/semester_registration.py` reads tenant-filtered assignment data and
calls audited option-group, section-assignment and student-registration RPCs.
Student identity is always resolved from the authenticated actor by the database.
`academics/student_transfers.py` calls the audited transfer and department-head
RPCs with only the actor and tenant; the database derives student and scope.
`academics/teaching_assignments.py` calls the audited teaching assignment RPCs the
same way; the database derives the receiving department and the actor's authority.
`academics/my_classes.py` calls the read-only My Classes RPCs the same way. The
teaching and responsibility tables stay closed even to the service role.
`academics/class_attendance.py` calls the class attendance RPCs the same way; its
tables are closed too, so every read and change goes through those functions.
`academics/class_assessments.py` calls the class assessment RPCs in the same way, and
`academics/class_timetables.py` the class timetable RPCs.
`admin/member_responsibilities.py` also reads a member's own current appointments
for their profile through `read_my_responsibilities`.

Database access modules are grouped by feature, following the API, service and
schema layout. Existing queries, tenant filters, RPC calls and return values
remain in their owning modules.

| Package | Repository modules |
| --- | --- |
| `academics/` | `academic_setup.py`: existing tenant-scoped joins/writer; `academic_structure.py`: tenant-filtered workspace records, audit activity and the additive writer |
| `admin/` | `admin_academics.py` (student account identity and approvals), `admin_audit.py` (including one member's history), `admin_faqs.py`, `admin_knowledge.py` (sources and documents), `admin_memberships.py`, `admin_notices.py`, `member_departments.py`, `member_invitations.py`, `member_profiles.py` (employee profiles and additional departments), `member_responsibilities.py` (Class In-Charge, Subject Coordinator), `member_roles.py`, `institution_admins.py` (administrators and the Owner) |
| `ai/` | `ai_response.py`, `conversation.py`, `message.py`, `message_citation.py`, `chat_turns.py` (service-only durable turn RPCs) |
| `email/` | `email_outbox.py` |
| `invitations/` | `platform_admin_invitations.py`, `student_onboarding.py` |
| `knowledge/` | `embeddings.py`, `ingestion.py`, `public_knowledge.py`, `retrieval_operation.py`, `vector_search.py`; `resources.py` calls scoped revision/library and audience-search RPCs |
| `platform/` | `platform_institutions.py`, `tenancy.py` |
| `students/` | `student_content.py` (tenant-scoped notices and resources), `student_directory.py` (admin-scoped directory reads and audited profile mutations), `student_notifications.py` |
| `shared/` | `query_pages.py` (shared row reads and pagination) |

`invitations/student_onboarding.py` calls a service-role-only, tenant-scoped
identity-review and pending-invitation management RPCs; it does not fetch
another institution's account details.
`students/student_directory.py` calls the separate service-role-only directory RPC
and returns only rows belonging to the requested institution. Its profile,
active-state and guarded-deletion RPCs recheck the actor and tenant, audit
successful mutations atomically, and refuse deletion while any linked record
exists.

Import repositories and helpers explicitly:

```python
from app.repositories.admin import admin_academics as identity_repo
from app.repositories.shared.query_pages import read_all
```

Package `__init__.py` files do not eagerly import repositories. Add database
operations to the owning feature and reuse shared pagination helpers rather
than copying them. Keep business orchestration in services and authorization
policy in the existing service/core layers.

Callers pass database clients to repository operations. Preserve tenant scope,
query projections and pagination behavior when extending these operations.
`academics/academic_setup.py` deletes unused departments/programs exclusively
through their atomic `delete_unused_academic_department` and
`delete_unused_academic_program` RPCs with server-derived actor/tenant.
Calendar and class-section deletes call `delete_unused_academic_calendar_record`
with a server-selected entity. Section storage stays in `academic_structure.py`;
dated years/semesters stay in `academic_setup.py`. No table DELETE is issued here.
Tests and mock targets use the same canonical module paths as application code.
Conversation reads include the stored resource/source institution; inserts only
write those columns when creating a resource-scoped conversation. Database
triggers forbid subsequent scope or owner reassignment.

`ai/message_citation.py` reads history cards through the owner-scoped
`read_conversation_citations` RPC. It never reconstructs cards from browser input
or from retrieved context without persisted citations.

The retained `admin_academics.py` import path supports login, account
registration and approvals. Its projections contain identity fields only;
academic master references, rosters, results and attendance queries are removed.

Historical phase reports and evidence snapshots may refer to former flat paths;
Git history retains those versions.

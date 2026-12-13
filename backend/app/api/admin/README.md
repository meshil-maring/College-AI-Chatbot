# Admin API

`admin.py` assembles the feature routers. It owns the shared `admin` tag and
permission dependency; it contains no endpoint handlers.

| Module | Responsibility |
| --- | --- |
| `dependencies.py` | Permission policy map, fail-closed authorization, Admin/Staff role dependencies and feature router factory |
| `common.py` | Institution/row/student guards, database client access and audit recording |
| `overview.py` | Admin identity and dashboard |
| `members/memberships.py` | Staff/faculty onboarding decisions, roster, role, primary department, activate/suspend/deactivate and invitations |
| `members/profiles.py` | Staff/faculty employee profiles, additional departments and account history (`users.read` + `audit.read`) |
| `members/administrators.py` | Institution administrators under `/admin/institution-admins`: list, Owner invitations (with access areas), per-administrator access (`PUT …/{user_id}/access`), employee profile (`PUT …/{user_id}/profile`: the Owner for anyone, an administrator for themselves), Owner-only invitation resend, removal, ownership transfer. Not `/admin/administrators`: the policy lookup keeps the path from its last `/admin` |
| `members/responsibilities.py` | Class In-Charge and Subject Coordinator appointments (HOD stays under `/admin/department-heads`) |
| `knowledge_sources.py` | Knowledge source creation, listing and updates |
| `documents.py` | Document listing, upload, versions and deletion |
| `faqs.py` | FAQ management; `PATCH` with `is_published` publishes or unpublishes. Publishing copies the text into the AI sources, which takes seconds; 502 `RAG_SYNC_FAILED` or 409 `FAQ_CHANGED` leaves a draft |
| `notices.py` | Notice management; `PATCH` with `is_published` publishes or unpublishes |
| `student_approvals.py` | Pending student account queue, approval and rejection |
| `student_onboarding.py` | Student invitations, identity review, paginated directory, authenticated pending invitation email correction/edits/cancellation, profile edits, access state and guarded deletion |
| `audit.py` | Audit log queries |
| `permissions.py` | Staff permission delegation |

## Shared boundaries

Each feature creates its router with `dependencies.create_feature_router()`.
The factory gives leaf routes their `/admin` prefix so permission checks see the
same route templates, including `{student_id}` and other placeholders, when
routers are nested. Do not add another `/admin` prefix when including a feature.

`admin.py` applies `_authorize_admin_endpoint` to every included feature. The
central map requires an explicit permission policy for each method/path;
missing policies deny access. Endpoint role dependencies reuse the same `_ADMIN`
and `_APPROVAL` objects from `dependencies.py`.
The permission boundary resolves the same role/institution dependency before
checking permissions, so another tenant's or an unrelated role's permissions
cannot authorize the handler.

Tenant guards and audit writes go through `common`. Student approval retains its
existing service-owned atomic provisioning/audit workflow. Approval passes the
authenticated actor to the service; it does not issue a second approval audit.
Student profile mutations instead use server-validated grants and audited,
tenant-scoped RPCs; deletion is rejected whenever a foreign key references the
student profile.
Features call the existing services and repositories. Academic management,
rosters, attendance, examinations and faculty teaching APIs are retired.

Document upload/version URLs delegate to the shared revision workflow and leave
the current published manifest intact. File-source PATCH and revision-managed
deletion require the new reviewed workflow; the canonical FAQ editor retains
its existing explicitly public synchronization. Notices are never copied into
the AI sources: only students and Faculty read them. See the
[resource API contract](../../../../docs/architecture/ai-chatbot/API.md).

## Adding an endpoint

1. Add the handler to its feature module, using `_ADMIN` or `_APPROVAL` as appropriate.
2. Add its method and full `/admin/...` route template to `_ADMIN_ROUTE_PERMISSIONS`.
3. Retain institution/row checks and audit recording for the operation.
4. For a new feature, use `create_feature_router()` and include it in `admin.py`.
5. Check permission coverage and endpoint behavior. Keep literal student paths
   such as `/students/pending` before `/students/{student_id}`.

Tests patch the module that owns a dependency: services/repositories directly,
or `app.api.admin.common.get_admin_client` and
`app.api.admin.common.record_audit` for shared API helpers. Patches no longer
target implementation attributes on the router assembler.

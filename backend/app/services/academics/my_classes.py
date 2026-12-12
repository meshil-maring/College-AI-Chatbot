"""Read the classes a Faculty member teaches or looks after.

The route admits active Faculty grants with student reads and pins the
institution. The SQL functions decide which classes and sections open: those the
member teaches now, their section as Class In-Charge, and those of a department
they currently head. Anything else is reported as not found.
"""

from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.academics import my_classes as repository
from app.services.academics.database_errors import translate_database_error


# The my_class migrations have not been applied to this database yet.
_NOT_INSTALLED = (
    503, "MY_CLASSES_NOT_INSTALLED",
    "My Classes needs a database update that has not been applied yet. Contact your administrator.",
)
MY_CLASS_ERRORS = {
    "P0002": (404, "CLASS_NOT_FOUND", "This class was not found, or you do not have access to it."),
    "42501": (403, "FORBIDDEN", "Only active faculty members can open My Classes."),
    "42883": _NOT_INSTALLED,
    "PGRST202": _NOT_INSTALLED,
}


def _read(reader, user, *record_id):
    actor, tenant = user.get("user_id"), user.get("institution_id")
    if not actor or not tenant:
        raise AppError("You do not have permission to perform this action", 403, "FORBIDDEN")
    client = get_admin_client()
    try:
        return reader(client, str(actor), str(tenant), *record_id)
    except Exception as exc:
        known = MY_CLASS_ERRORS.get(str(getattr(exc, "code", "")))
        if known:
            status, code, message = known
            raise AppError(message, status, code) from exc
        raise translate_database_error(exc) from exc


def overview(user):
    return _read(repository.overview, user)


def subject_class(user, offering_id):
    return _read(repository.subject_class, user, offering_id)


def section(user, section_id):
    return _read(repository.section, user, section_id)

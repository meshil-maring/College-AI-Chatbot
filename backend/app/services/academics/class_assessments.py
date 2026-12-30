"""Keep the marks of a class, and read a student's own.

The class routes admit active Faculty grants with student reads and pin the
institution. The SQL functions decide which classes open, who may enter, publish or
correct marks and until when, and they add up every total. A student needs an approved
account and their own registration grant, and reads only their own published marks.
"""

from decimal import Decimal

from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.academics import class_assessments as repository
from app.services.academics.authorization import own_student_scope
from app.services.academics.database_errors import translate_database_error


# The class_assessments migrations have not been applied to this database yet.
_NOT_INSTALLED = (
    503, "MARKS_NOT_INSTALLED",
    "Marks need a database update that has not been applied yet. Contact your administrator.",
)
MARKS_ERRORS = {
    "P0002": (404, "MARKS_NOT_FOUND", "This was not found, or you do not have access to it."),
    "P1701": (
        403, "MARKS_READ_ONLY",
        "Only the subject teacher enters marks. A Head of Department can correct them after they are published.",
    ),
    "P1702": (422, "MARKS_DAY_INVALID", "Choose a day of the term that is not in the future."),
    "P1703": (
        403, "MARKS_LOCKED",
        "The days for correcting these marks have passed. A Head of Department can still correct them.",
    ),
    "P1704": (
        409, "MARKS_STUDENTS_CHANGED",
        "The students of this class have changed since you opened it. Check the list and save again.",
    ),
    "P1705": (
        409, "MARKS_CHANGED",
        "Someone else changed this after you opened it. Check the latest marks and save again.",
    ),
    "P1706": (422, "MARKS_ABOVE_MAXIMUM", "A mark must be from 0 to the maximum, with at most two decimals."),
    "P1707": (409, "MARKS_MISSING", "Give every student a mark, or mark them absent, before you publish."),
    "P1708": (409, "MARKS_ALREADY_PUBLISHED", "These marks are already published."),
    "23505": (409, "MARKS_NAME_TAKEN", "This class already has one with this name. Choose another name."),
    "23514": (422, "MARKS_DETAILS_INVALID", "Check the name, the maximum and the pass mark."),
    "42883": _NOT_INSTALLED,
    "PGRST202": _NOT_INSTALLED,
}


def _call(operation):
    try:
        return operation()
    except AppError:
        raise
    except Exception as exc:
        known = MARKS_ERRORS.get(str(getattr(exc, "code", "")))
        if known:
            status, code, message = known
            raise AppError(message, status, code) from exc
        raise translate_database_error(exc) from exc


def _member(user):
    actor, tenant = user.get("user_id"), user.get("institution_id")
    if not actor or not tenant:
        raise AppError("You do not have permission to perform this action", 403, "FORBIDDEN")
    return get_admin_client(), str(actor), str(tenant)


def _number(value):
    """A mark of at most two decimals, as JSON sends it."""
    return float(value) if isinstance(value, Decimal) else value


def _details(body):
    return {
        "name": body.name, "kind": body.kind, "held_on": body.held_on.isoformat(),
        "maximum": _number(body.maximum), "pass_mark": _number(body.pass_mark),
    }


def listed(user, offering_id):
    return _call(lambda: repository.listed(*_member(user), offering_id))


def one(user, offering_id, assessment_id):
    return _call(lambda: repository.one(*_member(user), offering_id, assessment_id))


def create(user, offering_id, body):
    return _call(lambda: repository.create(*_member(user), offering_id, _details(body)))


def update(user, offering_id, assessment_id, body):
    return _call(lambda: repository.update(
        *_member(user), offering_id, assessment_id, body.version, _details(body)))


def save_marks(user, offering_id, assessment_id, body):
    marks = {str(student): _number(mark) for student, mark in body.marks.items()}
    return _call(lambda: repository.save_marks(*_member(user), offering_id, assessment_id, body.version, marks))


def publish(user, offering_id, assessment_id, version):
    return _call(lambda: repository.publish(*_member(user), offering_id, assessment_id, version))


def remove(user, offering_id, assessment_id, version):
    return _call(lambda: repository.remove(*_member(user), offering_id, assessment_id, version))


def own(user):
    tenant = own_student_scope(user, "registration.own.read")
    return _call(lambda: repository.own(get_admin_client(), str(user["user_id"]), tenant))

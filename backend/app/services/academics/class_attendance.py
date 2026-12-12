"""Mark and read class attendance, and read a student's own.

The class routes admit active Faculty grants with student reads and pin the
institution. The SQL functions decide which classes open, who may mark, correct or
remove one and for which days, and they count every mark. A student needs an
approved account and their own registration grant, and reads only their own marks.
"""

from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.academics import class_attendance as repository
from app.services.academics.authorization import own_student_scope
from app.services.academics.database_errors import translate_database_error


_NOT_FOUND = (404, "ATTENDANCE_NOT_FOUND", "This class was not found, or you do not have access to it.")
# The class was marked, or removed, since the page read that day.
_DAY_CHANGED = (
    409, "ATTENDANCE_DAY_CHANGED",
    "The classes saved for this day have changed since you opened it. Check them before you save again.",
)
# The class_attendance migrations have not been applied to this database yet.
_NOT_INSTALLED = (
    503, "ATTENDANCE_NOT_INSTALLED",
    "Attendance needs a database update that has not been applied yet. Contact your administrator.",
)
ATTENDANCE_ERRORS = {
    "P0002": _NOT_FOUND,
    "P1601": (403, "ATTENDANCE_READ_ONLY", "Only the subject teacher or a Head of Department can change attendance."),
    "P1602": (422, "ATTENDANCE_DAY_INVALID", "Choose a day of the term that is not in the future."),
    "P1603": (
        403, "ATTENDANCE_LOCKED",
        "The days for changing this class have passed. A Head of Department can still correct it.",
    ),
    "P1604": _DAY_CHANGED,
    "23505": _DAY_CHANGED,
    "P1605": (
        409, "ATTENDANCE_STUDENTS_CHANGED",
        "The students of this class have changed since you opened it. Check the list and save again.",
    ),
    "P1606": (
        409, "ATTENDANCE_CHANGED",
        "Someone else changed this class after you opened it. Check the latest marks and save again.",
    ),
    "23514": (422, "ATTENDANCE_MARKS_INVALID", "Choose Present, Absent, Late or On duty for each student."),
    "42883": _NOT_INSTALLED,
    "PGRST202": _NOT_INSTALLED,
}


def _call(operation):
    try:
        return operation()
    except AppError:
        raise
    except Exception as exc:
        known = ATTENDANCE_ERRORS.get(str(getattr(exc, "code", "")))
        if known:
            status, code, message = known
            raise AppError(message, status, code) from exc
        raise translate_database_error(exc) from exc


def _member(user):
    actor, tenant = user.get("user_id"), user.get("institution_id")
    if not actor or not tenant:
        raise AppError("You do not have permission to perform this action", 403, "FORBIDDEN")
    return get_admin_client(), str(actor), str(tenant)


def _student(user):
    tenant = own_student_scope(user, "registration.own.read")
    return get_admin_client(), str(user["user_id"]), tenant


def _marks(marks):
    return {str(student): mark for student, mark in marks.items()}


def register(user, offering_id):
    return _call(lambda: repository.register(*_member(user), offering_id))


def held(user, offering_id, session_id):
    return _call(lambda: repository.held(*_member(user), offering_id, session_id))


def mark(user, offering_id, body):
    return _call(lambda: repository.mark(
        *_member(user), offering_id, body.held_on.isoformat(), body.class_number, _marks(body.marks)))


def correct(user, offering_id, session_id, body):
    return _call(lambda: repository.correct(
        *_member(user), offering_id, session_id, body.version, _marks(body.marks)))


def remove(user, offering_id, session_id, version):
    return _call(lambda: repository.remove(*_member(user), offering_id, session_id, version))


def own(user):
    return _call(lambda: repository.own(*_student(user)))


def own_subject(user, offering_id):
    return _call(lambda: repository.own_subject(*_student(user), offering_id))

"""Keep the college day and each section's weekly timetable, and read one's own week.

The routes admit active grants and pin the institution. The SQL functions decide who
may open or change a timetable, find the clashes that stop publishing, and work out
which classes fall on which day. A student needs an approved account and their own
registration grant, and reads only the subjects they registered for.
"""

from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.academics import class_timetables as repository
from app.services.academics.authorization import own_student_scope
from app.services.academics.database_errors import translate_database_error


# The class timetable migrations have not been applied to this database yet.
_NOT_INSTALLED = (
    503, "TIMETABLE_NOT_INSTALLED",
    "Timetables need a database update that has not been applied yet. Contact your administrator.",
)
TIMETABLE_ERRORS = {
    "P0002": (404, "TIMETABLE_NOT_FOUND", "This was not found, or you do not have access to it."),
    "P1801": (
        403, "TIMETABLE_READ_ONLY",
        "Only an administrator changes period times and holidays. Timetables are changed by an administrator "
        "or the section's Head of Department.",
    ),
    "P1802": (
        422, "SCHEDULE_INVALID",
        "Check the time zone and the period times. Periods must follow one another, with at least one for classes.",
    ),
    "P1803": (
        409, "SCHEDULE_IN_USE",
        "A timetable still uses a period or a working day you took away. Move those classes first.",
    ),
    "P1804": (
        409, "TIMETABLE_CHOICES_CHANGED",
        "A subject, period or working day has changed since you opened this. Check the timetable and save again.",
    ),
    "P1805": (
        409, "TIMETABLE_CHANGED",
        "Someone else changed this after you opened it. Check the latest version and save again.",
    ),
    "P1806": (409, "TIMETABLE_CLASHES", "This timetable has clashes. Fix them before you publish."),
    "P1807": (422, "TIMETABLE_START_INVALID", "Choose a start day in the section's term, today or later."),
    "P1808": (409, "TIMETABLE_EMPTY", "Add at least one class before you publish."),
    "P1809": (
        409, "TIMETABLE_IN_USE", "This timetable is already in use. Publish a new one to replace it.",
    ),
    "23505": (409, "SCHEDULE_HOLIDAY_EXISTS", "This holiday is already on the list."),
    "23514": (422, "TIMETABLE_DETAILS_INVALID", "Check the names, times and days you entered."),
    "42883": _NOT_INSTALLED,
    "PGRST202": _NOT_INSTALLED,
}


def _call(operation):
    try:
        return operation()
    except AppError:
        raise
    except Exception as exc:
        known = TIMETABLE_ERRORS.get(str(getattr(exc, "code", "")))
        if known:
            status, code, message = known
            raise AppError(message, status, code) from exc
        raise translate_database_error(exc) from exc


def _member(user):
    actor, tenant = user.get("user_id"), user.get("institution_id")
    if not actor or not tenant:
        raise AppError("You do not have permission to perform this action", 403, "FORBIDDEN")
    return get_admin_client(), str(actor), str(tenant)


def _day(day):
    return day.isoformat() if day else None


def schedule(user):
    return _call(lambda: repository.schedule(*_member(user)))


def save_schedule(user, body):
    periods = [period.model_dump(mode="json") for period in body.periods]
    return _call(lambda: repository.save_schedule(
        *_member(user), body.version, body.time_zone, body.working_days, periods))


def add_holiday(user, body):
    return _call(lambda: repository.add_holiday(
        *_member(user), body.name, body.starts_on.isoformat(), body.ends_on.isoformat()))


def remove_holiday(user, holiday_id):
    return _call(lambda: repository.remove_holiday(*_member(user), holiday_id))


def listed(user):
    return _call(lambda: repository.listed(*_member(user)))


def one(user, section_id):
    return _call(lambda: repository.one(*_member(user), section_id))


def save(user, section_id, body):
    entries = [entry.model_dump(mode="json") for entry in body.entries]
    return _call(lambda: repository.save(
        *_member(user), section_id, body.version, body.starts_on.isoformat(), entries))


def publish(user, section_id, version):
    return _call(lambda: repository.publish(*_member(user), section_id, version))


def remove(user, section_id, timetable_id, version):
    return _call(lambda: repository.remove(*_member(user), section_id, version, timetable_id))


def teaching_week(user, day):
    return _call(lambda: repository.teaching_week(*_member(user), _day(day)))


def student_week(user, day):
    tenant = own_student_scope(user, "registration.own.read")
    return _call(lambda: repository.student_week(get_admin_client(), str(user["user_id"]), tenant, _day(day)))

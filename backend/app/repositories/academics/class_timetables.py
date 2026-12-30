"""Atomic, audited class timetable RPCs.

Only the authenticated actor and tenant are passed with the request values; the
database derives on every call who may open or change a timetable, and finds clashes.
"""


def _run(client, function, actor_id, tenant, **values):
    return client.rpc(function, {"p_actor": actor_id, "p_tenant": tenant, **values}).execute().data


def schedule(client, actor_id, tenant):
    return _run(client, "read_college_schedule", actor_id, tenant)


def save_schedule(client, actor_id, tenant, version, time_zone, working_days, periods):
    return _run(
        client, "save_college_schedule", actor_id, tenant, p_version=version,
        p_time_zone=time_zone, p_working_days=working_days, p_periods=periods,
    )


def add_holiday(client, actor_id, tenant, name, starts_on, ends_on):
    return _run(
        client, "add_college_holiday", actor_id, tenant, p_name=name, p_starts_on=starts_on, p_ends_on=ends_on,
    )


def remove_holiday(client, actor_id, tenant, holiday_id):
    return _run(client, "remove_college_holiday", actor_id, tenant, p_holiday=holiday_id)


def listed(client, actor_id, tenant):
    return _run(client, "read_class_timetables", actor_id, tenant)


def one(client, actor_id, tenant, section_id):
    return _run(client, "read_class_timetable", actor_id, tenant, p_section=section_id)


def save(client, actor_id, tenant, section_id, version, starts_on, entries):
    return _run(
        client, "save_class_timetable", actor_id, tenant, p_section=section_id, p_version=version,
        p_starts_on=starts_on, p_entries=entries,
    )


def publish(client, actor_id, tenant, section_id, version):
    return _run(client, "publish_class_timetable", actor_id, tenant, p_section=section_id, p_version=version)


def remove(client, actor_id, tenant, section_id, version, timetable_id):
    return _run(
        client, "remove_class_timetable", actor_id, tenant, p_section=section_id, p_version=version,
        p_timetable=timetable_id,
    )


def teaching_week(client, actor_id, tenant, day):
    return _run(client, "read_my_teaching_timetable", actor_id, tenant, p_day=day)


def student_week(client, actor_id, tenant, day):
    return _run(client, "read_my_timetable", actor_id, tenant, p_day=day)

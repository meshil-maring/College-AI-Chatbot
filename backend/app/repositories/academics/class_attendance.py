"""Atomic, audited class attendance RPCs.

Only the authenticated actor and tenant are passed with the request values; the
database derives on every call which classes open and who may change them.
"""


def _class(actor_id, tenant, offering_id, **values):
    return {"p_actor": actor_id, "p_tenant": tenant, "p_offering": offering_id, **values}


def register(client, actor_id, tenant, offering_id):
    return client.rpc("read_class_attendance", _class(actor_id, tenant, offering_id)).execute().data


def held(client, actor_id, tenant, offering_id, session_id):
    return client.rpc("read_class_attendance_session", _class(
        actor_id, tenant, offering_id, p_session=session_id)).execute().data


def mark(client, actor_id, tenant, offering_id, held_on, class_number, marks):
    return client.rpc("mark_class_attendance", _class(
        actor_id, tenant, offering_id, p_held_on=held_on, p_class_number=class_number, p_marks=marks)).execute().data


def correct(client, actor_id, tenant, offering_id, session_id, version, marks):
    return client.rpc("correct_class_attendance", _class(
        actor_id, tenant, offering_id, p_session=session_id, p_version=version, p_marks=marks)).execute().data


def remove(client, actor_id, tenant, offering_id, session_id, version):
    return client.rpc("remove_class_attendance", _class(
        actor_id, tenant, offering_id, p_session=session_id, p_version=version)).execute().data


def own(client, actor_id, tenant):
    return client.rpc("read_my_attendance", {"p_actor": actor_id, "p_tenant": tenant}).execute().data


def own_subject(client, actor_id, tenant, offering_id):
    return client.rpc("read_my_subject_attendance", _class(actor_id, tenant, offering_id)).execute().data

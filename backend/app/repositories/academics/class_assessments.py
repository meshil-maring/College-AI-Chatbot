"""Atomic, audited class assessment RPCs.

Only the authenticated actor and tenant are passed with the request values; the
database derives on every call which classes open and who may change their marks.
"""


def _class(actor_id, tenant, offering_id, **values):
    return {"p_actor": actor_id, "p_tenant": tenant, "p_offering": offering_id, **values}


def _details(details):
    return {f"p_{name}": value for name, value in details.items()}


def listed(client, actor_id, tenant, offering_id):
    return client.rpc("read_class_assessments", _class(actor_id, tenant, offering_id)).execute().data


def one(client, actor_id, tenant, offering_id, assessment_id):
    return client.rpc("read_class_assessment", _class(
        actor_id, tenant, offering_id, p_assessment=assessment_id)).execute().data


def create(client, actor_id, tenant, offering_id, details):
    return client.rpc("create_class_assessment", _class(
        actor_id, tenant, offering_id, **_details(details))).execute().data


def update(client, actor_id, tenant, offering_id, assessment_id, version, details):
    return client.rpc("update_class_assessment", _class(
        actor_id, tenant, offering_id, p_assessment=assessment_id, p_version=version, **_details(details))).execute().data


def save_marks(client, actor_id, tenant, offering_id, assessment_id, version, marks):
    return client.rpc("save_class_assessment_marks", _class(
        actor_id, tenant, offering_id, p_assessment=assessment_id, p_version=version, p_marks=marks)).execute().data


def publish(client, actor_id, tenant, offering_id, assessment_id, version):
    return client.rpc("publish_class_assessment", _class(
        actor_id, tenant, offering_id, p_assessment=assessment_id, p_version=version)).execute().data


def remove(client, actor_id, tenant, offering_id, assessment_id, version):
    return client.rpc("remove_class_assessment", _class(
        actor_id, tenant, offering_id, p_assessment=assessment_id, p_version=version)).execute().data


def own(client, actor_id, tenant):
    return client.rpc("read_my_marks", {"p_actor": actor_id, "p_tenant": tenant}).execute().data

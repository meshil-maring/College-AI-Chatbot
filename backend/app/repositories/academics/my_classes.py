"""Reads of a Faculty member's own classes and student lists.

Only the authenticated actor and tenant are passed with the requested ID; the
database derives on every read which classes and sections the actor may open.
"""


def overview(client, actor_id, tenant):
    return client.rpc("read_my_classes", {"p_actor": actor_id, "p_tenant": tenant}).execute().data


def subject_class(client, actor_id, tenant, offering_id):
    return client.rpc("read_my_class", {
        "p_actor": actor_id, "p_tenant": tenant, "p_offering": offering_id,
    }).execute().data


def section(client, actor_id, tenant, section_id):
    return client.rpc("read_my_class_section", {
        "p_actor": actor_id, "p_tenant": tenant, "p_section": section_id,
    }).execute().data

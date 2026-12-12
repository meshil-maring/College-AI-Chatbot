"""Production-shaped settings shared by the startup configuration tests.

Every value is a placeholder, so no real production secret is ever needed.
"""

from __future__ import annotations

from app.config import Settings

# Fake-but-realistic credential SHAPES used only to prove values never leak.
FAKE_SERVICE_KEY = "sb_secret_real-looking-service-role-key-1234567890abcdef"
FAKE_ANON_KEY = "sb_publishable_real-looking-anon-key-1234567890abcdef"
FAKE_OPENROUTER_KEY = "sk-or-v1-1234567890abcdef1234567890abcdef"


def production_settings(**overrides) -> Settings:
    """A fully-configured, production-shaped Settings object (fake values).

    Debug mode is read only as ``APP_DEBUG``; Settings ignores unknown names,
    so ``debug=False`` here would silently leave it switched on.
    """
    base = dict(
        _env_file=None,  # never read the developer's local .env
        environment="production",
        APP_DEBUG=False,
        dev_test_mode=False,
        supabase_url="https://prod-ref.supabase.co",
        supabase_publishable_key=FAKE_ANON_KEY,
        supabase_secret_key=FAKE_SERVICE_KEY,
        supabase_jwks_url="https://prod-ref.supabase.co/auth/v1/.well-known/jwks.json",
        openrouter_api_key=FAKE_OPENROUTER_KEY,
        r2_endpoint_url="https://example.r2.cloudflarestorage.com",
        r2_access_key_id="fake-r2-access-key",
        r2_secret_access_key="fake-r2-secret-key",
        r2_bucket="documents",
        allowed_hosts="api.example.edu",
        email_provider="mailgun",
        email_from="no-reply@example.edu",
        email_base_url="https://app.example.edu",
        email_provider_api_key="provider-key-placeholder",
        mailgun_api_key="key-test-placeholder",
        mailgun_domain="mg.example.edu",
        mailgun_base_url="https://api.mailgun.net",
        mailgun_webhook_signing_key="signing-test-placeholder",
        email_outbox_token_encryption_key=(
            "MDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA="
        ),
    )
    base.update(overrides)
    return Settings(**base)

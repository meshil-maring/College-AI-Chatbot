"""Keep the automated tests offline and independent of a developer's `.env`.

Pytest loads this file before any test imports `app.config`. The tests then use
the placeholders below and the application defaults, never the live credentials
that `.env` may hold. Variables exported in the shell still win.

`BACKEND_ENV=local` is left alone, so the same tests can run against the local
Supabase stack (see docs/architecture/local-database.md).
"""

import os
from unittest.mock import patch

from app.core.configuration import environment_files

# Nothing listens on port 9, so a call that a test forgot to mock fails there
# instead of reaching a live service.
OFFLINE_SETTINGS = {
    "SUPABASE_URL": "http://127.0.0.1:9",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_offline_dummy",
    "SUPABASE_SECRET_KEY": "sb_secret_offline_dummy",
    "SUPABASE_JWKS_URL": "http://127.0.0.1:9/auth/v1/.well-known/jwks.json",
    "R2_ENDPOINT_URL": "http://127.0.0.1:9",
    "R2_ACCESS_KEY_ID": "offline-dummy",
    "R2_SECRET_ACCESS_KEY": "offline-dummy",
    "R2_BUCKET": "college-ai-knowledge",
    "OPENROUTER_API_KEY": "offline-dummy",
}

if environment_files.backend_mode() != "local":
    for name, value in OFFLINE_SETTINGS.items():
        os.environ.setdefault(name, value)
    # Settings are read once, on import, so `.env` only has to be hidden here.
    with patch.object(environment_files, "backend_env_files", return_value=None):
        import app.config  # noqa: F401

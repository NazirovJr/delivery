"""Django settings for the Dastras delivery backend.

All deployment-specific values come from environment variables (see .env.example).
"""
from datetime import timedelta
from pathlib import Path

import environ
from celery.schedules import crontab
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env", overwrite=False)

DEBUG = env.bool("DJANGO_DEBUG", default=False)
# Demo stack (demo.sh, CI): allows seed_demo and fixed OTP test numbers outside DEBUG.
DEMO_MODE = env.bool("DASTRAS_DEMO", default=False)


def _require_secret(name, default_in_debug=None):
    """A real secret from the environment; only DEBUG may fall back to a development value."""
    value = env(name, default="")
    weak = len(value) < 32 or value.startswith(("change-me", "dev-insecure"))
    if weak and not DEBUG:
        raise ImproperlyConfigured(f"{name} must be set to a random string of 32+ characters (DJANGO_DEBUG is off)")
    return value or default_in_debug


SECRET_KEY = _require_secret("DJANGO_SECRET_KEY", "dev-insecure-change-me")
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
# The container health check calls http://localhost:8000/livez from inside.
ALLOWED_HOSTS += [h for h in ("localhost", "127.0.0.1") if h not in ALLOWED_HOSTS]
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])
# Behind Caddy (HTTPS). Cookies only over HTTPS unless running in debug.
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = env.bool("SECURE_COOKIES", default=not DEBUG)
# Caddy terminates TLS and sets X-Forwarded-Proto; port 8000 must not be reachable except through it.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https") if env.bool("BEHIND_PROXY", default=True) else None
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
# HSTS and the HTTPS redirect stay off by default so the plain-http demo works; turn them on in production.
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=0)
SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool("SECURE_HSTS_INCLUDE_SUBDOMAINS", default=False)
SECURE_HSTS_PRELOAD = env.bool("SECURE_HSTS_PRELOAD", default=False)
SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=False)
SECURE_REDIRECT_EXEMPT = [r"^health$", r"^livez$"]  # the container health check speaks plain http

INSTALLED_APPS = [
    # unfold must come before django.contrib.admin
    "unfold",
    "unfold.contrib.filters",
    "unfold.contrib.import_export",
    "modeltranslation",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.gis",
    "corsheaders",
    "leaflet",
    "import_export",
    "auditlog",
    "apps.accounts",
    "apps.core",
    "apps.catalog",
    "apps.orders",
    "apps.delivery",
    "apps.support",
    "apps.api",
]

MIDDLEWARE = [
    "config.observability.RequestIdMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "auditlog.middleware.AuditlogMiddleware",
    "apps.api.middleware.ThrottleMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

DATABASES = {
    "default": env.db(
        "DATABASE_URL", default="postgis://dastras:dastras@localhost:5432/dastras"
    )
}
DATABASES["default"]["ENGINE"] = "django.contrib.gis.db.backends.postgis"
DATABASES["default"]["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=60)

AUTH_USER_MODEL = "accounts.User"
LOGIN_URL = "admin:login"
LOGIN_REDIRECT_URL = "admin:index"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
]
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Languages: Tajik first, Russian second. English kept for developers.
LANGUAGE_CODE = "ru"
LANGUAGES = [("tg", "Тоҷикӣ"), ("ru", "Русский"), ("en", "English")]
MODELTRANSLATION_DEFAULT_LANGUAGE = "ru"
MODELTRANSLATION_LANGUAGES = ("tg", "ru")
MODELTRANSLATION_FALLBACK_LANGUAGES = ("ru", "tg")
LOCALE_PATHS = [BASE_DIR / "locale"]
TIME_ZONE = "Asia/Dushanbe"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = env("MEDIA_URL", default="/media/")
PUBLIC_BASE_URL = env("PUBLIC_BASE_URL", default="")
CUSTOMER_APP_URL = env("CUSTOMER_APP_URL", default="")  # "Download the app" button on the public menu page
MEDIA_ROOT = env("MEDIA_ROOT", default=str(BASE_DIR / "media"))

# The native apps send no Origin header; this is only for web builds. Allow-all must be asked for.
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_ALL_ORIGINS = env.bool("CORS_ALLOW_ALL_ORIGINS", default=DEBUG)
CORS_ALLOW_HEADERS = ["*"]

REDIS_URL = env("REDIS_URL", default="")
CACHES = {
    "default": (
        {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": REDIS_URL}
        if REDIS_URL
        else {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}
    )
}

# Server-side Google key for the /maps proxy; without it the proxy never calls Google.
GOOGLE_MAPS_SERVER_API_KEY = env("GOOGLE_MAPS_SERVER_API_KEY", default="")
GOOGLE_MAPS_TIMEOUT = env.float("GOOGLE_MAPS_TIMEOUT", default=5.0)
GOOGLE_MAPS_DAILY_LIMIT = env.int("GOOGLE_MAPS_DAILY_LIMIT", default=2000)  # paid calls; cache hits are free

CELERY_BROKER_URL = env("CELERY_BROKER_URL", default=REDIS_URL or "memory://")
CELERY_TASK_ALWAYS_EAGER = env.bool("CELERY_TASK_ALWAYS_EAGER", default=not REDIS_URL)
if CELERY_TASK_ALWAYS_EAGER and not (DEBUG or env.bool("ALLOW_CELERY_EAGER", default=False)):
    raise ImproperlyConfigured("Celery tasks would run inline in the web process: set REDIS_URL (or ALLOW_CELERY_EAGER=1)")
CELERY_TIMEZONE = TIME_ZONE
# A task is acknowledged after it ran, so a worker killed mid-task hands it back to the queue; the limits stop a hung one.
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_TASK_SOFT_TIME_LIMIT = 60
CELERY_TASK_TIME_LIMIT = 90
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
UNASSIGNED_ALERT_MAX = env.int("UNASSIGNED_ALERT_MAX", default=6)  # reminders per order, one every `unassigned_alert_minutes`
# repeats to the office for an order only it can accept, one every `unaccepted_alert_minutes`, each with an SMS
OFFICE_REMINDER_MAX = env.int("OFFICE_REMINDER_MAX", default=6)
OTP_RETENTION_DAYS = env.int("OTP_RETENTION_DAYS", default=7)
AUDIT_RETENTION_DAYS = env.int("AUDIT_RETENTION_DAYS", default=365)  # change history; 0 = keep forever
NOTIFICATION_RETENTION_DAYS = env.int("NOTIFICATION_RETENTION_DAYS", default=90)
VOICE_RETENTION_DAYS = env.int("VOICE_RETENTION_DAYS", default=30)  # after the order ended
VOICE_URL_TTL = timedelta(minutes=env.int("VOICE_URL_TTL_MINUTES", default=60))  # a signed link to a voice note
HEARTBEAT_PING_URL = env("HEARTBEAT_PING_URL", default="")  # e.g. a healthchecks.io ping URL; empty = off
# Static schedule for `celery -A config beat` (the `beat` service); a lost countdown task is recovered by the sweep.
CELERY_BEAT_SCHEDULE = {
    "sweep-order-reminders": {"task": "apps.orders.tasks.sweep_reminders_task", "schedule": 60.0},
    "heartbeat": {"task": "apps.accounts.tasks.heartbeat_task", "schedule": 300.0},
    "cleanup-old-rows": {"task": "apps.accounts.tasks.cleanup_task", "schedule": crontab(hour=3, minute=30)},
    "purge-voice-notes": {"task": "apps.orders.tasks.purge_voice_notes_task", "schedule": crontab(hour=3, minute=45)},
}

# --- Auth tokens (JWT, as the Enatega apps expect: they read the `exp` claim) ---
JWT_SECRET = _require_secret("JWT_SECRET", SECRET_KEY)
if not DEBUG and JWT_SECRET == SECRET_KEY:
    raise ImproperlyConfigured("JWT_SECRET must differ from DJANGO_SECRET_KEY")
# Access tokens are short for staff (office) and a day for everyone else; a refresh token renews them.
JWT_ACCESS_TTL_STAFF = timedelta(minutes=env.int("JWT_ACCESS_TTL_STAFF_MINUTES", default=15))
JWT_ACCESS_TTL = timedelta(days=env.int("JWT_ACCESS_TTL_DAYS", default=1))
JWT_REFRESH_TTL = timedelta(days=env.int("JWT_REFRESH_TTL_DAYS", default=30))  # sliding: renewed on every use
PUBLIC_TOKEN_TTL = timedelta(hours=env.int("PUBLIC_TOKEN_TTL_HOURS", default=12))

# --- SMS one-time codes ---
SMS_BACKEND = env("SMS_BACKEND", default="console")  # console | osonsms | budgetsms | failover
SMS_SENDER = env("SMS_SENDER", default="Dastras")
# 11-character hash of the Android app, added as the last line of the code SMS (SMS Retriever); empty = no line
SMS_ANDROID_APP_HASH = env("SMS_ANDROID_APP_HASH", default="")
OSONSMS_LOGIN = env("OSONSMS_LOGIN", default="")
OSONSMS_TOKEN = env("OSONSMS_TOKEN", default="")
OSONSMS_BASE_URL = env("OSONSMS_BASE_URL", default="https://api.osonsms.com")
BUDGETSMS_USERNAME = env("BUDGETSMS_USERNAME", default="")
BUDGETSMS_USERID = env("BUDGETSMS_USERID", default="")
BUDGETSMS_HANDLE = env("BUDGETSMS_HANDLE", default="")
OTP_LENGTH = env.int("OTP_LENGTH", default=6)
OTP_TTL = timedelta(minutes=env.int("OTP_TTL_MINUTES", default=5))
OTP_MAX_ATTEMPTS = env.int("OTP_MAX_ATTEMPTS", default=5)
OTP_MAX_SENDS_PER_WINDOW = env.int("OTP_MAX_SENDS_PER_WINDOW", default=3)
OTP_SEND_WINDOW = timedelta(minutes=env.int("OTP_SEND_WINDOW_MINUTES", default=10))
# Fixed code for store review / demo numbers only, e.g. "+992900000001:111111"
OTP_TEST_NUMBERS = dict(
    item.split(":", 1) for item in env.list("OTP_TEST_NUMBERS", default=[]) if ":" in item
)
if OTP_TEST_NUMBERS and not (DEBUG or DEMO_MODE):
    raise ImproperlyConfigured("OTP_TEST_NUMBERS (fixed codes) are allowed only in the demo stack (DASTRAS_DEMO=1)")
# SMS go only to these country codes. The caps count code SMS over all numbers and addresses; 0 = no cap.
SMS_ALLOWED_PREFIXES = env.list("SMS_ALLOWED_PREFIXES", default=[]) or ["+992", "+7"]
SMS_MAX_PER_HOUR = env.int("SMS_MAX_PER_HOUR", default=300)
SMS_MAX_PER_DAY = env.int("SMS_MAX_PER_DAY", default=2000)
CHAT_CLOSE_HOURS = env.int("CHAT_CLOSE_HOURS", default=24)  # after delivery or cancellation; 0 = never

# Per-address request caps, see apps/api/middleware.py
THROTTLE_GRAPHQL_PER_MINUTE = env.int("THROTTLE_GRAPHQL_PER_MINUTE", default=600)
# Websocket subscriptions: per connection, and queued messages per subscription
GRAPHQL_WS_MAX_SUBSCRIPTIONS = env.int("GRAPHQL_WS_MAX_SUBSCRIPTIONS", default=20)
GRAPHQL_WS_QUEUE_SIZE = env.int("GRAPHQL_WS_QUEUE_SIZE", default=100)
THROTTLE_REFRESH_PER_IP = env.int("THROTTLE_REFRESH_PER_15MIN", default=120)
THROTTLE_ADMIN_LOGIN_PER_5MIN = env.int("THROTTLE_ADMIN_LOGIN_PER_5MIN", default=10)

# --- Push (the Enatega apps register Expo push tokens) ---
PUSH_BACKEND = env("PUSH_BACKEND", default="console")  # console | expo
EXPO_ACCESS_TOKEN = env("EXPO_ACCESS_TOKEN", default="")

PHONENUMBER_DEFAULT_REGION = "TJ"

# LOG_FORMAT: json (one object per line, with the request id) | text (readable, for a terminal)
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"request_id": {"()": "config.observability.RequestIdFilter"}},
    "formatters": {
        "json": {"()": "config.observability.JsonFormatter"},
        "text": {"format": "%(asctime)s %(levelname)s [%(request_id)s] %(name)s: %(message)s"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "filters": ["request_id"],
            "formatter": env("LOG_FORMAT", default="text" if DEBUG else "json"),
        }
    },
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", default="INFO")},
    # uvicorn sets up its own plain handlers; take them over so every line is in one format
    "loggers": {
        name: {"handlers": ["console"], "level": "INFO", "propagate": False}
        for name in ("uvicorn", "uvicorn.error", "uvicorn.access")
    },
}

# Error reporting: off unless SENTRY_DSN is set; request bodies, cookies and user data are not sent
SENTRY_DSN = env("SENTRY_DSN", default="")
if SENTRY_DSN:
    from config.observability import init_sentry

    init_sentry(
        SENTRY_DSN,
        environment=env("SENTRY_ENVIRONMENT", default=""),
        release=env("SENTRY_RELEASE", default=""),
        traces_sample_rate=env.float("SENTRY_TRACES_SAMPLE_RATE", default=0.0),
    )

# GraphQL list caps: client page size, operational order feeds, office rider/merchant lists
MAX_PAGE_SIZE = env.int("MAX_PAGE_SIZE", default=100)
MAX_FEED_SIZE = env.int("MAX_FEED_SIZE", default=200)
OFFICE_LIST_CAP = env.int("OFFICE_LIST_CAP", default=500)

from .unfold import UNFOLD  # noqa: E402,F401

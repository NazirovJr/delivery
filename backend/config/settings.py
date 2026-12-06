"""Django settings for the Dastras delivery backend.

All deployment-specific values come from environment variables (see .env.example).
"""
from datetime import timedelta
from pathlib import Path

import environ

BASE_DIR = Path(__file__).resolve().parent.parent
env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env", overwrite=False)

SECRET_KEY = env("DJANGO_SECRET_KEY", default="dev-insecure-change-me")
DEBUG = env.bool("DJANGO_DEBUG", default=False)
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
# The container health check calls http://localhost:8000/health from inside.
ALLOWED_HOSTS += [h for h in ("localhost", "127.0.0.1") if h not in ALLOWED_HOSTS]
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])
# Behind Caddy (HTTPS). Cookies only over HTTPS unless running in debug.
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = env.bool("SECURE_COOKIES", default=not DEBUG)
# Caddy terminates TLS and sets X-Forwarded-Proto. No SSL redirect here: HTTPS is Caddy's job,
# and the plain-HTTP demo must keep working. Django sends HSTS only on requests it sees as secure.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=0 if DEBUG else 31536000)
SECURE_CONTENT_TYPE_NOSNIFF = True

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
MEDIA_ROOT = env("MEDIA_ROOT", default=str(BASE_DIR / "media"))

# The native apps need no CORS; list origins only for a browser client.
CORS_ALLOW_ALL_ORIGINS = env.bool("CORS_ALLOW_ALL_ORIGINS", default=False)
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_HEADERS = ["*"]

REDIS_URL = env("REDIS_URL", default="")
CACHES = {
    "default": (
        {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": REDIS_URL}
        if REDIS_URL
        else {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}
    )
}

CELERY_BROKER_URL = env("CELERY_BROKER_URL", default=REDIS_URL or "memory://")
CELERY_TASK_ALWAYS_EAGER = env.bool("CELERY_TASK_ALWAYS_EAGER", default=not REDIS_URL)
CELERY_TIMEZONE = TIME_ZONE

# --- Auth tokens (JWT, as the Enatega apps expect: they read the `exp` claim) ---
JWT_SECRET = env("JWT_SECRET", default=SECRET_KEY)
JWT_ACCESS_TTL = timedelta(days=env.int("JWT_ACCESS_TTL_DAYS", default=30))
PUBLIC_TOKEN_TTL = timedelta(hours=env.int("PUBLIC_TOKEN_TTL_HOURS", default=12))

# --- SMS one-time codes ---
SMS_BACKEND = env("SMS_BACKEND", default="console")  # console | osonsms | budgetsms | failover
SMS_SENDER = env("SMS_SENDER", default="Dastras")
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

# --- Push (the Enatega apps register Expo push tokens) ---
PUSH_BACKEND = env("PUSH_BACKEND", default="console")  # console | expo
EXPO_ACCESS_TOKEN = env("EXPO_ACCESS_TOKEN", default="")

PHONENUMBER_DEFAULT_REGION = "TJ"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", default="INFO")},
}

if SENTRY_DSN := env("SENTRY_DSN", default=""):
    from .sentry import init as init_sentry

    init_sentry(
        SENTRY_DSN,
        env("SENTRY_ENVIRONMENT", default="production"),
        env.float("SENTRY_TRACES_SAMPLE_RATE", default=0.0),
    )

from .unfold import UNFOLD  # noqa: E402,F401

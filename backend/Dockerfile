# Ubuntu 24.04 ships Python 3.12 and GDAL 3.8 (needed by GeoDjango).
FROM ubuntu:24.04

RUN apt-get update && apt-get install -y --no-install-recommends \
        python3.12 python3.12-venv gdal-bin gettext ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    VIRTUAL_ENV=/opt/venv PATH=/opt/venv/bin:$PATH
RUN python3.12 -m venv /opt/venv
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN DJANGO_SECRET_KEY=build python manage.py collectstatic --noinput \
    && DJANGO_SECRET_KEY=build python manage.py compilemessages --ignore=.venv

RUN useradd --system app && mkdir -p /app/media && chown -R app /app/media
USER app

EXPOSE 8000
CMD ["uvicorn", "config.asgi:application", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--proxy-headers", "--forwarded-allow-ips=*"]

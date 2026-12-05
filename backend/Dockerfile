FROM python:3.12-slim

# GeoDjango needs GDAL/GEOS/PROJ; gettext for compilemessages
RUN apt-get update && apt-get install -y --no-install-recommends \
        gdal-bin libgdal-dev gettext \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN DJANGO_SECRET_KEY=build python manage.py collectstatic --noinput \
    && DJANGO_SECRET_KEY=build python manage.py compilemessages --ignore=.venv

EXPOSE 8000
CMD ["uvicorn", "config.asgi:application", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--proxy-headers"]

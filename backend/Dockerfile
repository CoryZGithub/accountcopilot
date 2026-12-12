FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    KB_DIR=/app/kb \
    DATABASE_URL=sqlite:////app/accountcopilot.db

COPY backend/pyproject.toml ./backend/pyproject.toml
COPY backend/app ./backend/app
COPY kb ./kb

RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir ./backend

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

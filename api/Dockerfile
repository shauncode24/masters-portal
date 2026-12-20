# One image for both processes.
#   API (default):  uvicorn
#   Worker:         python -m app.worker
FROM python:3.14-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
# Tesseract otherwise starts several threads, which slow each other down on a fraction of a CPU.
ENV OMP_THREAD_LIMIT=1
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY templates ./templates
RUN useradd --system --uid 10001 portal
USER portal

EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.asgi:app --host 0.0.0.0 --port ${PORT:-8000}"]

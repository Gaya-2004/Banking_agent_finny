FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install Python deps first for better layer caching
COPY adk/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# Copy app code
COPY adk/ /app

# Default ADK FastAPI port; Azure may provide WEBSITES_PORT (or PORT).
EXPOSE 8000

CMD ["sh", "-c", "PORT=${PORT:-${WEBSITES_PORT:-8000}}; uvicorn main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]



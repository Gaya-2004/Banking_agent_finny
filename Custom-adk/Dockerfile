FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install Python deps first for better layer caching
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# Copy app code
COPY . /app

# Azure App Service for Containers commonly uses WEBSITES_PORT (or PORT).
# We'll honor both and default to 8001 (matches local dev docs).
EXPOSE 8001

CMD ["sh", "-c", "PORT=${PORT:-${WEBSITES_PORT:-8001}}; uvicorn main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]





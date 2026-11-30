FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Chromium + driver para o Selenium (issue #103)
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium chromium-driver \
    && rm -rf /var/lib/apt/lists/*
ENV COLETA_SELENIUM_CHROME_BIN=/usr/bin/chromium

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

EXPOSE 8000

# Produção (Railway): sem --reload e na porta que a plataforma define em $PORT.
# Um único processo de propósito: com vários workers o APScheduler rodaria a coleta em dobro.
# No desenvolvimento, o docker-compose.yml troca este comando por um com --reload.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]

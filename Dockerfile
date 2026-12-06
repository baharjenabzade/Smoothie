# Smoothie: one container. Node builds the React app, then FastAPI serves the API and the built app on one origin.

FROM node:24-alpine AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8010
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=web /app/frontend/dist /app/frontend/dist
# run as an unprivileged user; /data is where a persistent disk is mounted for voice notes
RUN useradd --create-home app && mkdir -p /data/uploads && chown -R app /data /app
USER app
EXPOSE 8010
# --proxy-headers: behind the host's load balancer, rate limits must see each visitor's real IP, not the proxy's
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]

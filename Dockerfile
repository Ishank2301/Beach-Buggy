FROM mcr.microsoft.com/playwright/python:v1.55.0-noble AS browser
WORKDIR /tests
RUN pip install --no-cache-dir playwright==1.55.0
COPY checks/browser.py /tests/check.py
ENTRYPOINT ["python", "/tests/check.py"]
FROM node:24-bookworm-slim AS assets
WORKDIR /game
COPY package*.json ./
RUN npm ci
COPY src/ src/
COPY index.html tsconfig.json vite.config.ts ./
RUN npm run lint && npm test && npm run build && test -s dist/index.html && ls dist/assets/*.js

FROM nginxinc/nginx-unprivileged:1.28-alpine AS proxy
COPY --from=assets /game/dist/ /usr/share/nginx/html/
COPY proxy.conf /etc/nginx/conf.d/default.conf
HEALTHCHECK --interval=4s --timeout=3s --retries=15 CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1

FROM python:3.12-slim AS packages
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

FROM python:3.12-slim AS api
COPY --from=packages /install /usr/local
WORKDIR /app
COPY api/index.py api/index.py
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=4s --timeout=3s --retries=15 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"
CMD ["uvicorn","api.index:app","--host","0.0.0.0","--port","8000"]

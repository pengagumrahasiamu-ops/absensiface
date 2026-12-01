# Multi-stage build untuk bundel statis apps/kiosk (/kiosk/) & apps/dashboard (/dashboard/)
# + Nginx reverse proxy dengan terminasi TLS lokal.

# ---- Stage 1: Build apps/kiosk (ringan, tanpa shadcn/ui) ----
FROM node:22-alpine AS kiosk-builder

WORKDIR /build/kiosk

COPY apps/kiosk/package.json apps/kiosk/package-lock.json ./
RUN npm ci

COPY apps/kiosk/ ./

ARG VITE_BASE_PATH=/kiosk/
ARG VITE_API_BASE_URL=
ARG VITE_KIOSK_API_KEY=

ENV VITE_BASE_PATH=${VITE_BASE_PATH} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_KIOSK_API_KEY=${VITE_KIOSK_API_KEY}

# Pastikan model deteksi wajah ringan lokal (MediaPipe WASM + TFLite) tersedia sebelum build
RUN if [ ! -f public/models/blaze_face_short_range.tflite ] || [ ! -d public/models/wasm ]; then \
      npm run setup:models; \
    fi && npm run build

# ---- Stage 2: Build apps/dashboard (shadcn/ui) ----
FROM node:22-alpine AS dashboard-builder

WORKDIR /build/dashboard

COPY apps/dashboard/package.json apps/dashboard/package-lock.json ./
RUN npm ci

COPY apps/dashboard/ ./

ARG VITE_DASHBOARD_BASE_PATH=/dashboard/
ARG VITE_API_BASE_URL=

ENV VITE_BASE_PATH=${VITE_DASHBOARD_BASE_PATH} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build

# ---- Stage 3: Nginx Reverse Proxy + Static Bundles ----
FROM nginx:1.27-alpine

RUN rm -rf /usr/share/nginx/html/* \
    && mkdir -p /usr/share/nginx/html/kiosk /usr/share/nginx/html/dashboard /etc/nginx/certs

COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY --from=kiosk-builder /build/kiosk/dist /usr/share/nginx/html/kiosk
COPY --from=dashboard-builder /build/dashboard/dist /usr/share/nginx/html/dashboard

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]

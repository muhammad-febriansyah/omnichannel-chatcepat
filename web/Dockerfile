FROM node:24-alpine
WORKDIR /app
RUN apk add --no-cache su-exec

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# NEXT_PUBLIC_* di-inline ke bundle SAAT BUILD (bukan runtime) → wajib ada di build stage.
# Nilai datang dari build args (lihat docker-compose.prod.yml → build.args).
ARG NEXT_PUBLIC_WS_URL
ARG NEXT_PUBLIC_FB_APP_ID
ARG NEXT_PUBLIC_WA_CONFIG_ID
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL \
    NEXT_PUBLIC_FB_APP_ID=$NEXT_PUBLIC_FB_APP_ID \
    NEXT_PUBLIC_WA_CONFIG_ID=$NEXT_PUBLIC_WA_CONFIG_ID \
    NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Build produksi (bukan dev/Turbopack HMR — hindari reload-loop & panic di container).
RUN npm run build && chown -R node:node .next

EXPOSE 3000
# Starts as root only to fix the ownership of the uploads volume, then runs as "node".
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]
CMD ["npm", "run", "start"]

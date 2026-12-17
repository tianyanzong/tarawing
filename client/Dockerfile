# Tarawing frontend. Build context: client/
FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# Next writes its rewrites during the build, so the API address must be given
# here; setting it on a running container has no effect.
ARG API_PROXY_TARGET=http://server:3301
ENV API_PROXY_TARGET=$API_PROXY_TARGET
# Downloads the fonts from Google Fonts (see app/fonts.ts).
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
# Page titles and the sitemap ask the API while the site runs.
ARG API_PROXY_TARGET=http://server:3301
ENV API_PROXY_TARGET=$API_PROXY_TARGET

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.js ./

USER node
EXPOSE 3300
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3300/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3300"]

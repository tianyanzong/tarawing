# Tarawing API. Build context: server/
FROM node:24-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY . .
# The same syntax check `npm run build` does in the PM2 deployment.
RUN npm run build

USER node
EXPOSE 3301
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3301)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Node directly, not through npm, so a stop signal reaches the process.
CMD ["node", "server.js"]

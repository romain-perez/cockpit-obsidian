# Cockpit in a container. Nothing is installed: the server only needs Node, and dist/ is compiled before.
# From the root of the repository:
#   npm run build && docker build --platform linux/arm64 -f docker/Dockerfile -t cockpit:<version> .
FROM node:26-bookworm-slim
WORKDIR /app
COPY package.json ./
COPY shared ./shared
COPY server ./server
COPY dist ./dist
ENV NODE_ENV=production \
    NODE_NO_WARNINGS=1 \
    TZ=Europe/Zurich \
    COCKPIT_CONFIG=/config/cockpit.config.json
USER node
EXPOSE 4321
HEALTHCHECK --interval=60s --timeout=5s --start-period=20s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4321/api/device').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/main.ts"]

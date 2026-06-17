# Arcus API — production container.
# Works on Railway, Render, Fly.io, or any Docker host.
# Build context is the server/ directory (this file's location).

FROM node:22-alpine AS build
WORKDIR /app
# Install all deps (incl. dev) so tsc is available for the build.
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
# Only production deps in the final image.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
# Compiled JS from the build stage.
COPY --from=build /app/dist ./dist

# The host injects PORT; default to 3001 for local docker runs.
ENV PORT=3001
EXPOSE 3001

# Simple healthcheck hitting the existing /health route.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]

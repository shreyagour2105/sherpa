FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json shared/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY shared shared
COPY backend backend
COPY content content
RUN npm run build -w @sherpa/shared && npm run build -w @sherpa/backend

FROM node:22-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN groupadd --system sherpa && useradd --system --gid sherpa sherpa
WORKDIR /app

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/shared/package.json ./shared/package.json
COPY --from=build /app/shared/dist ./shared/dist
COPY --from=build /app/backend/package.json ./backend/package.json
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/content ./content
RUN npm ci --omit=dev --workspace=@sherpa/shared --workspace=@sherpa/backend && chown -R sherpa:sherpa /app

USER sherpa
ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "backend/dist/server.js"]

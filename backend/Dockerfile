FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json shared/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY shared shared
COPY frontend frontend
COPY backend backend
COPY content content
# Frontend unit tests (type-checked by tsc -b) import the shared practice-lesson solutions.
COPY tests/practiceSolutions.ts tests/practiceSolutions.ts
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_GOOGLE_OAUTH_ENABLED
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY \
    VITE_GOOGLE_OAUTH_ENABLED=$VITE_GOOGLE_OAUTH_ENABLED
RUN npm run typecheck -w @sherpa/shared && npm run build -w frontend && npm run build -w @sherpa/backend

FROM node:22-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN groupadd --system sherpa && useradd --system --gid sherpa sherpa
WORKDIR /app

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/shared/package.json ./shared/package.json
COPY --from=build /app/shared/tsconfig.json ./shared/tsconfig.json
COPY --from=build /app/shared/src ./shared/src
COPY --from=build /app/backend/package.json ./backend/package.json
COPY --from=build /app/backend/tsconfig.json ./backend/tsconfig.json
COPY --from=build /app/backend/src ./backend/src
COPY --from=build /app/frontend/package.json ./frontend/package.json
COPY --from=build /app/frontend/dist ./frontend/dist
COPY --from=build /app/content ./content
RUN npm ci --omit=dev --workspace=@sherpa/shared --workspace=@sherpa/backend && chown -R sherpa:sherpa /app

USER sherpa
ENV NODE_ENV=production
EXPOSE 10000
CMD ["./node_modules/.bin/tsx", "backend/src/server.ts"]

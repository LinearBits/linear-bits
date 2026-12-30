# syntax=docker/dockerfile:1

# ==============================================================================
# LinearBits Single-Unit Container (Go Pad API + Embedded ERP + Jobs + Hocuspocus + Web SPA)
# ==============================================================================
# Builds and runs the entire platform as one deployable unit owned by Node
# (`productionServer.mjs` on $PORT), supervising `serve`, Go `server`,
# embedded Linear ERP (../linear-erp), embedded Linear Jobs (../linear-job),
# and the embedded Yjs Hocuspocus relay.
# Optional external compute services (Piston code sandbox, Python ML) connect
# seamlessly when configured and degrade cleanly when omitted.

# --- Stage 1: Go backend (`server` + ERP tools + private runtime assets) ---
FROM golang:1.26.11-bookworm AS go-build
WORKDIR /src/backend
ENV GOWORK=off CGO_ENABLED=1
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 \
 && rm -rf /var/lib/apt/lists/*

COPY backend/go.* ./
COPY backend/realtime/go.* ./realtime/
COPY backend/shared/go.* ./shared/
COPY extensions/study-journal/backend/go.* /src/extensions/study-journal/backend/
COPY .release-deps/linear-job/backend/go.* /linear-job/backend/
COPY .release-deps/linear-erp/backend/go.* /linear-erp/backend/
COPY backend/scripts/prepare-zen-native.py ./scripts/prepare-zen-native.py
RUN --mount=type=cache,id=s/f131a7b0-23c0-4091-97e8-509f6bee1343-/go/pkg/mod,target=/go/pkg/mod,sharing=locked \
    python3 scripts/prepare-zen-native.py && go mod download

COPY backend/ ./
COPY extensions/study-journal/backend/ /src/extensions/study-journal/backend/
COPY .release-deps/linear-job/backend/ /linear-job/backend/
COPY .release-deps/linear-erp/backend/ /linear-erp/backend/
RUN --mount=type=cache,id=s/f131a7b0-23c0-4091-97e8-509f6bee1343-/go/pkg/mod,target=/go/pkg/mod,sharing=locked \
    --mount=type=cache,id=s/f131a7b0-23c0-4091-97e8-509f6bee1343-/root/.cache/go-build,target=/root/.cache/go-build,sharing=locked \
    mkdir -p /out/bin \
 && go test ./internal/domains/learning/learning -run '^(TestValidateMemoryRoomBook|TestValidateSceneBook)$' -count=1 \
 && go build -tags "erp_embedded ext_study_journal jobs_embedded" -ldflags="-s -w" -o /out/bin/server ./cmd/server \
 && go build -tags "erp_embedded ext_study_journal jobs_embedded" -ldflags="-s -w" -o /out/bin/migrate ./cmd/migrate \
 && go build -ldflags="-s -w" -o /out/bin/rekey-secrets ./cmd/rekey-secrets \
 && mkdir -p /out/migrations \
 && cp -R /src/backend/db/migrations/. /out/migrations/ \
 && if [ -d /src/extensions/study-journal/backend/migrations/study_journal ]; then cp -R /src/extensions/study-journal/backend/migrations/study_journal /out/migrations/study_journal; fi \
 && if [ -d /linear-erp/backend/db/migrations/erp ]; then cp -R /linear-erp/backend/db/migrations/erp /out/migrations/erp; fi \
 && if [ -d /linear-job/backend/db/migrations/jobs ]; then cp -R /linear-job/backend/db/migrations/jobs /out/migrations/jobs; fi \
 && mkdir -p /tmp/erp-bin \
 && go build -ldflags="-s -w" -o /tmp/erp-bin/ \
      github.com/LinearBits/linear-erp/cmd/migrate \
      github.com/LinearBits/linear-erp/cmd/seed \
      github.com/LinearBits/linear-erp/cmd/create-admin \
      github.com/LinearBits/linear-erp/cmd/script-runner \
      github.com/LinearBits/linear-erp/cmd/outbox-dlq \
      github.com/LinearBits/linear-erp/cmd/rekey-secrets \
 && mv /tmp/erp-bin/migrate /out/bin/erp-migrate \
 && mv /tmp/erp-bin/seed /out/bin/erp-seed \
 && mv /tmp/erp-bin/create-admin /out/bin/erp-create-admin \
 && mv /tmp/erp-bin/script-runner /out/bin/erp-script-runner \
 && mv /tmp/erp-bin/outbox-dlq /out/bin/erp-outbox-dlq \
 && mv /tmp/erp-bin/rekey-secrets /out/bin/erp-rekey-secrets \
 && rmdir /tmp/erp-bin \
 && sh scripts/stage-runtime-private.sh private /out/private

# --- Stage 2: Embedded Hocuspocus collaboration relay dependencies ---
FROM node:24.19.0-bookworm-slim AS relay-deps
WORKDIR /out/hocuspocus
COPY linear-services/hocuspocus/package.json linear-services/hocuspocus/package-lock.json ./
RUN --mount=type=cache,id=s/f131a7b0-23c0-4091-97e8-509f6bee1343-/root/.npm,target=/root/.npm,sharing=locked \
    npm ci --omit=dev --no-audit --no-fund
COPY linear-services/hocuspocus/ ./

# --- Stage 3: Frontend workspace dependencies ---
FROM node:24.19.0-bookworm-slim AS learn-deps
WORKDIR /app

COPY package.json package-lock.json .npmrc tsconfig.base.json ./
COPY web/package.json web/
COPY linear-services/hocuspocus/package.json linear-services/hocuspocus/
COPY packages/anim-runtime/package.json packages/anim-runtime/
COPY packages/anim-animations/package.json packages/anim-animations/
COPY packages/arch-tools/package.json packages/arch-tools/
COPY packages/block-editor/package.json packages/block-editor/
COPY packages/code-puzzle/package.json packages/code-puzzle/
COPY packages/credentials-contracts/package.json packages/credentials-contracts/
COPY packages/design/package.json packages/design/
COPY packages/draft-editor/package.json packages/draft-editor/
COPY packages/realtime/package.json packages/realtime/
COPY packages/recording-tools/package.json packages/recording-tools/
COPY packages/rooms-3d/package.json packages/rooms-3d/
COPY packages/sdk/package.json packages/sdk/
COPY packages/shared/package.json packages/shared/
COPY packages/typealong/package.json packages/typealong/
COPY extensions/animation-hub/package.json extensions/animation-hub/
COPY extensions/course-workbench/package.json extensions/course-workbench/
COPY extensions/study-journal/package.json extensions/study-journal/
COPY scripts/postinstall.mjs scripts/build-workspaces.mjs scripts/run-workspaces.mjs scripts/ensure-content-sync.mjs scripts/sync-installed-packs.mjs scripts/add-import-extensions.mjs scripts/
COPY scripts/lib/siblingCourses.mjs scripts/lib/
ARG TARGETARCH
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN --mount=type=cache,id=s/f131a7b0-23c0-4091-97e8-509f6bee1343-/root/.npm,target=/root/.npm,sharing=locked \
    LINEARBITS_DEFER_CONTENT_SYNC=1 npm ci --no-audit --no-fund \
 && case "${TARGETARCH:-$(dpkg --print-architecture)}" in \
      amd64) native_arch=x64 ;; \
      arm64) native_arch=arm64 ;; \
      *) echo "Unsupported build architecture: ${TARGETARCH:-unknown}" >&2; exit 1 ;; \
    esac \
 && pin() { v="$(node -p "require('./node_modules/$1/package.json').version" 2>/dev/null || true)"; \
      if [ -n "$v" ]; then echo "$2@$v"; else echo "$2"; fi; } \
 && missing="" \
 && for pair in "rollup:@rollup/rollup-linux-${native_arch}-gnu" "rolldown:@rolldown/binding-linux-${native_arch}-gnu" "lightningcss:lightningcss-linux-${native_arch}-gnu" "@tailwindcss/oxide:@tailwindcss/oxide-linux-${native_arch}-gnu"; do \
      parent="${pair%%:*}"; pkg="${pair#*:}"; \
      if [ ! -d "node_modules/$pkg" ]; then missing="$missing $(pin "$parent" "$pkg")"; fi; \
    done \
 && if [ -n "$missing" ]; then LINEARBITS_DEFER_CONTENT_SYNC=1 npm install --no-save --no-audit --no-fund $missing; fi

# --- Stage 3b: Browser extension (Creators) build ---
FROM node:24.19.0-bookworm-slim AS creators-build
WORKDIR /linear-browser-extension
COPY .release-deps/linear-browser-extension/package.json .release-deps/linear-browser-extension/package-lock.json ./
COPY .release-deps/linear-browser-extension/extensions/creators/package.json extensions/creators/
COPY .release-deps/linear-browser-extension/extensions/leetcode/package.json extensions/leetcode/
ARG TARGETARCH
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN --mount=type=cache,id=s/f131a7b0-23c0-4091-97e8-509f6bee1343-/root/.npm,target=/root/.npm,sharing=locked \
    npm ci --no-audit --no-fund \
 && case "${TARGETARCH:-$(dpkg --print-architecture)}" in \
      amd64) native_arch=x64 ;; \
      arm64) native_arch=arm64 ;; \
      *) echo "Unsupported build architecture: ${TARGETARCH:-unknown}" >&2; exit 1 ;; \
    esac \
 && pin() { v="$(node -p "require('./node_modules/$1/package.json').version" 2>/dev/null || true)"; \
      if [ -n "$v" ]; then echo "$2@$v"; else echo "$2"; fi; } \
 && missing="" \
 && for pair in "rolldown:@rolldown/binding-linux-${native_arch}-gnu" "lightningcss:lightningcss-linux-${native_arch}-gnu" "@tailwindcss/oxide:@tailwindcss/oxide-linux-${native_arch}-gnu"; do \
      parent="${pair%%:*}"; pkg="${pair#*:}"; \
      if [ ! -d "node_modules/$pkg" ]; then missing="$missing $(pin "$parent" "$pkg")"; fi; \
    done \
 && if [ -n "$missing" ]; then npm install --no-save --no-audit --no-fund $missing; fi
COPY .release-deps/linear-browser-extension/extensions/tsconfig.base.json extensions/
COPY .release-deps/linear-browser-extension/extensions/creators extensions/creators
COPY .release-deps/linear-browser-extension/scripts scripts
COPY .release-deps/linear-browser-extension/LICENSE .release-deps/linear-browser-extension/NOTICE .release-deps/linear-browser-extension/LICENSE-MAP.md .release-deps/linear-browser-extension/ATTRIBUTIONS.md .release-deps/linear-browser-extension/TRADEMARKS.md .release-deps/linear-browser-extension/COMMERCIAL-LICENSE.md .release-deps/linear-browser-extension/CLA.md ./
COPY extensions/tsconfig.base.json .sources/linear-bits/extensions/tsconfig.base.json
COPY packages/recording-tools .sources/linear-bits/packages/recording-tools
RUN npm run build -w @linearbits/extension-creators

# --- Stage 4: Production SPA, extensions & judge bundle build ---
FROM learn-deps AS learn-build
ENV LINEAR_BITS_ROOT=/app
COPY scripts/lib/siblingCourses.d.mts scripts/lib/
ENV LINEARBITS_REQUIRE_ERP_SOURCE=1
ENV LINEARBITS_REQUIRE_JOBS_SOURCE=1
ENV LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE=1
ENV LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE=1
ENV LINEARBITS_REQUIRE_COURSES_SOURCE=1
ENV LINEARBITS_REQUIRE_ENCYCLOPEDIA_SOURCE=1
COPY LICENSE LICENSE-AGPL NOTICE LICENSE-MAP.md LICENSE-CANVAS.md LICENSE-CONTENT.md ATTRIBUTIONS.md TRADEMARKS.md COMMERCIAL-LICENSE.md CLA.md ./
COPY packages packages
COPY extensions extensions
COPY .release-deps/linear-courses /linear-courses
COPY .release-deps/linear-encyclopedia /linear-encyclopedia
COPY .release-deps/linear-job /linear-job
COPY .release-deps/linear-erp /linear-erp
COPY .release-deps/linear-memory-language /linear-memory-language
COPY --from=creators-build /linear-browser-extension /linear-browser-extension
COPY web web
# The hidden judge corpus is private: release staging copies
# linear-private/linear-bits/judge/hidden-cases.json to .release-private/judge/
# in the build context (docs/code-run.md). web/package.json keeps this COPY valid
# when it is absent (an OSS build), and that image refuses every trusted Submit.
# The folder is a pattern too: BuildKit fails on a missing literal parent folder.
COPY web/package.json .release-privat[e]/judge/hidden-cases.jso[n] /app/.release-private/judge/
ARG LINEARBITS_REQUIRE_JUDGE_HIDDEN=false
ENV LINEARBITS_JUDGE_CORPUS=/app/.release-private/judge/hidden-cases.json

WORKDIR /app/web
ARG BUILD_SHA=0000000
ARG VITE_SINGLE_UNIT=true
ARG VITE_API_SERVER_URL=/
ARG VITE_HOCUSPOCUS_URL=/collab
ARG VITE_ADMIN_EMAIL=
ARG VITE_ASSETS_URL=
ARG VITE_BIG_O_CITY_ORIGIN=
ARG VITE_PISTON_URL=/__runner/api/v2
ARG VITE_PISTON_LANGUAGES=go,python,java,typescript
ARG VITE_PUBLIC_APP_URL=
# check=skip=SecretsUsedInArgOrEnv
ARG VITE_STRIPE_PUBLISHABLE_KEY=
ARG VITE_SENTRY_DSN=
ARG VITE_STATUS_PAGE_URL=
ARG VITE_SOURCE_CODE_URL=
ARG VITE_DISABLE_EXTERNAL_ANALYTICS=1
ARG VITE_GTM_CONTAINER_ID=
ARG VITE_GOOGLE_SITE_VERIFICATION=
ARG VITE_PUBLIC_OPERATOR=
ARG CAPTURE_TRUSTED_ORIGINS=
ARG VITE_BUILD_ID=$BUILD_SHA
ARG RAILWAY_ENVIRONMENT_NAME=
ARG RAILWAY_GIT_COMMIT_SHA=
ARG SHIP_BUILD_ID=
# check=skip=SecretsUsedInArgOrEnv
ARG VITE_POSTHOG_PROJECT_TOKEN=
ARG VITE_POSTHOG_HOST=
ARG VITE_POSTHOG_ASSET_HOST=
ARG VITE_CLIENT_ERROR_ENDPOINT=
ARG VITE_LAYOUT_ENGINE=
ARG VITE_YJS_SUBDOC_TRANSPORT=
ARG VITE_YJS_SHADOW=
ARG VITE_YJS_SUBDOC_SHADOW=
# Off until ops publishes the catalog image variants (docs/DEPLOYMENT.md).
ARG VITE_CATALOG_IMAGE_VARIANTS=false

ENV VITE_SINGLE_UNIT=$VITE_SINGLE_UNIT
ENV VITE_API_SERVER_URL=$VITE_API_SERVER_URL
ENV VITE_HOCUSPOCUS_URL=$VITE_HOCUSPOCUS_URL
ENV VITE_ADMIN_EMAIL=$VITE_ADMIN_EMAIL
ENV VITE_ASSETS_URL=$VITE_ASSETS_URL
ENV VITE_BIG_O_CITY_ORIGIN=$VITE_BIG_O_CITY_ORIGIN
ENV VITE_PISTON_URL=$VITE_PISTON_URL
ENV VITE_PISTON_LANGUAGES=$VITE_PISTON_LANGUAGES
ENV VITE_PUBLIC_APP_URL=$VITE_PUBLIC_APP_URL
# check=skip=SecretsUsedInArgOrEnv
ENV VITE_STRIPE_PUBLISHABLE_KEY=$VITE_STRIPE_PUBLISHABLE_KEY
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
ENV VITE_STATUS_PAGE_URL=$VITE_STATUS_PAGE_URL
ENV VITE_SOURCE_CODE_URL=$VITE_SOURCE_CODE_URL
ENV VITE_DISABLE_EXTERNAL_ANALYTICS=$VITE_DISABLE_EXTERNAL_ANALYTICS
ENV VITE_GTM_CONTAINER_ID=$VITE_GTM_CONTAINER_ID
ENV VITE_GOOGLE_SITE_VERIFICATION=$VITE_GOOGLE_SITE_VERIFICATION
ENV VITE_PUBLIC_OPERATOR=$VITE_PUBLIC_OPERATOR
ENV CAPTURE_TRUSTED_ORIGINS=$CAPTURE_TRUSTED_ORIGINS
ENV VITE_BUILD_ID=$VITE_BUILD_ID
ENV VITE_RAILWAY_ENVIRONMENT_NAME=$RAILWAY_ENVIRONMENT_NAME
# check=skip=SecretsUsedInArgOrEnv
ENV VITE_POSTHOG_PROJECT_TOKEN=$VITE_POSTHOG_PROJECT_TOKEN
ENV VITE_POSTHOG_HOST=$VITE_POSTHOG_HOST
ENV VITE_POSTHOG_ASSET_HOST=$VITE_POSTHOG_ASSET_HOST
ENV VITE_CLIENT_ERROR_ENDPOINT=$VITE_CLIENT_ERROR_ENDPOINT
ENV VITE_LAYOUT_ENGINE=$VITE_LAYOUT_ENGINE
ENV VITE_YJS_SUBDOC_TRANSPORT=$VITE_YJS_SUBDOC_TRANSPORT
ENV VITE_YJS_SHADOW=$VITE_YJS_SHADOW
ENV VITE_YJS_SUBDOC_SHADOW=$VITE_YJS_SUBDOC_SHADOW
ENV VITE_CATALOG_IMAGE_VARIANTS=$VITE_CATALOG_IMAGE_VARIANTS

ENV NODE_OPTIONS=--max-old-space-size=4096
ENV RAYON_NUM_THREADS=2
RUN release_id="${SHIP_BUILD_ID:-${RAILWAY_GIT_COMMIT_SHA:-${VITE_BUILD_ID:-$BUILD_SHA}}}" \
 && if [ -n "$SHIP_BUILD_ID" ] && [ -n "$RAILWAY_GIT_COMMIT_SHA" ]; then \
      ship_commit="${SHIP_BUILD_ID%-dirty}"; \
      case "$RAILWAY_GIT_COMMIT_SHA" in "$ship_commit"*) ;; \
        *) case "$ship_commit" in "$RAILWAY_GIT_COMMIT_SHA"*) ;; \
             *) echo 'Release identity mismatch: explicit upload and Railway Git commit differ.' >&2; exit 1 ;; \
           esac ;; \
      esac; \
    fi \
 && if [ "$LINEARBITS_REQUIRE_JUDGE_HIDDEN" = "true" ] && [ ! -s "$LINEARBITS_JUDGE_CORPUS" ]; then \
      echo 'Hidden judge corpus missing: stage .release-private/judge/hidden-cases.json.' >&2; exit 1; \
    fi \
 && printf '%s\n' "$release_id" > /app/web/release-id \
 && printf 'upload\n' > /app/web/release-source \
 && node ../scripts/ensure-content-sync.mjs --force \
 && node scripts/gates/check-memory-room-catalog.mjs \
 && VITE_BUILD_ID="$release_id" \
    VITE_API_SERVER_URL="${VITE_API_SERVER_URL:-/}" \
    VITE_SINGLE_UNIT="${VITE_SINGLE_UNIT:-true}" \
    VITE_HOCUSPOCUS_URL="${VITE_HOCUSPOCUS_URL:-/collab}" \
    SKIP_BUILD_TYPECHECK=1 \
    npm run build \
 && node scripts/gates/bundle-budget.mjs \
 && node scripts/gates/pwa-budget.mjs \
 && mkdir -p server/judge/private \
 && rm -rf /app/.release-private

# --- Stage 5: Unified Single-Unit Runtime ---
FROM node:24.19.0-bookworm-slim
ARG TARGETARCH
ARG LINEARBITS_REQUIRE_JUDGE_HIDDEN=false
ARG TYPST_VERSION=0.15.1
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates fonts-noto-core wget xz-utils \
 && rm -rf /var/lib/apt/lists/* \
 && case "${TARGETARCH:-$(dpkg --print-architecture)}" in \
      amd64) typst_arch=x86_64-unknown-linux-musl ;; \
      arm64) typst_arch=aarch64-unknown-linux-musl ;; \
      *) echo "Unsupported Typst architecture: ${TARGETARCH:-unknown}" >&2; exit 1 ;; \
    esac \
 && wget -qO /tmp/typst.tar.xz "https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-${typst_arch}.tar.xz" \
 && tar -xf /tmp/typst.tar.xz -C /tmp \
 && mv "/tmp/typst-${typst_arch}/typst" /usr/local/bin/typst \
 && rm -rf /tmp/typst.tar.xz "/tmp/typst-${typst_arch}" \
 && typst --version
COPY web/scripts/static-server/package.json web/scripts/static-server/package-lock.json /opt/static-server/
RUN --mount=type=cache,id=s/f131a7b0-23c0-4091-97e8-509f6bee1343-/root/.npm,target=/root/.npm,sharing=locked \
    npm ci --prefix /opt/static-server --omit=dev --no-audit --no-fund \
 && ln -s /opt/static-server/node_modules/.bin/serve /usr/local/bin/serve \
 && serve --version

WORKDIR /app

COPY --from=learn-build --chown=node:node /app/web/dist ./dist
COPY --from=learn-build --chown=node:node /app/web/.private-error-maps ./private-error-maps
COPY --from=learn-build --chown=node:node /app/web/scripts/productionServer.mjs ./productionServer.mjs
COPY --from=learn-build --chown=node:node /app/web/scripts/judgeServer.mjs ./judgeServer.mjs
COPY --from=learn-build --chown=node:node /app/web/scripts/production-server ./production-server
COPY --from=learn-build --chown=node:node /app/web/server/judge/generated ./server/judge/generated
COPY --from=learn-build --chown=node:node /app/web/server/judge/private ./server/judge/private
COPY --from=learn-build --chown=root:root --chmod=0444 /app/web/release-id ./release-id
COPY --from=learn-build --chown=root:root --chmod=0444 /app/web/release-source ./release-source
COPY --from=learn-build --chown=node:node /app/web/scripts/serve.static.json ./serve.static.json

COPY --from=go-build --chown=node:node /out/bin/ ./bin/
COPY --from=go-build --chown=node:node /out/private/ ./private/
COPY --from=go-build --chown=node:node /out/migrations/ ./db/migrations/
COPY --from=go-build --chown=node:node /linear-erp/backend/db/seed/ ./erp/db/seed/
COPY --from=go-build --chown=node:node /linear-erp/backend/docs/swagger/ ./erp/docs/swagger/
COPY --from=go-build --chown=node:node /linear-erp/backend/docs/api/ ./erp/docs/api/
COPY --from=go-build --chown=node:node /src/backend/packs/catalog.json ./packs/catalog.json
COPY --from=relay-deps --chown=node:node /out/hocuspocus ./hocuspocus

RUN ln -sf /app/bin/rekey-secrets /app/rekey-secrets \
 && mkdir -p /app/uploads /app/packs /app/course-packs \
 && ln -sf /app/packs/catalog.json /app/course-packs/catalog.json \
 && chown -R node:node /app/uploads /app/packs /app/course-packs /app/private /app/erp /app/hocuspocus /app/bin \
 && chmod 0755 /app/packs /app/course-packs \
 && chmod 0644 /app/packs/catalog.json \
 && test -s ./server/judge/generated/judge-bundle.json \
 && test -s ./server/judge/generated/judge-harness.mjs \
 && test -s ./server/judge/generated/runner-support.json \
 && test -x ./bin/server \
 && test -x ./rekey-secrets \
 && test -x ./bin/erp-script-runner \
 && LINEARBITS_REQUIRE_JUDGE_HIDDEN="$LINEARBITS_REQUIRE_JUDGE_HIDDEN" node -e "import('./judgeServer.mjs').then(async (judge) => { const loaded = await judge.loadJudgeArtifacts(); if (process.env.LINEARBITS_REQUIRE_JUDGE_HIDDEN === 'true' && loaded.hiddenStatus !== 'ok') throw new Error('hidden judge suite: ' + loaded.hiddenStatus); await import('./productionServer.mjs'); })"

ARG BUILD_SHA=0000000
ENV SINGLE_UNIT=true
ENV NODE_ENV=production
ENV APP_ENV=production
ENV PORT=8080
ENV STATIC_PORT=8081
ENV BACKEND_PORT=8070
ENV BUILD_SHA=$BUILD_SHA
ENV VITE_API_SERVER_URL=/
ENV VITE_HOCUSPOCUS_URL=/collab
ENV BACKEND_BIN=/app/bin/server
ENV SCRIPT_RUNNER_PATH=/app/bin/erp-script-runner
ENV HOCUSPOCUS_SERVER_DIR=/app/hocuspocus
ENV PAD_EXTENSION_CATALOG=/app/packs/catalog.json
ENV MIGRATIONS_DIR=/app/db/migrations
ENV ERP_ENABLED=auto
ENV COLLAB_RELAY_EMBEDDED=true
ENV RUN_MIGRATIONS=true
ENV RUN_CONTENT_SEED=true

EXPOSE 8080
USER node
RUN test -r ./packs/catalog.json && test -r ./course-packs/catalog.json && test -r ./hocuspocus/server.mjs && test -w ./uploads

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(async r=>{const b=await r.json(); if(!r.ok||b.ok!==true) process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "productionServer.mjs"]

# Off-platform Postgres backup cron (see backup.sh and railway-settings.toml).
# Multi-stage builds pure-Go WAL-G (PITR base backups + WAL archiving) and bundles
# Kopia (deduplicated encrypted snapshots) alongside postgres:18-alpine.
FROM golang:1.26.11-alpine AS walg-builder
ARG WALG_VERSION=v3.0.10
RUN apk add --no-cache git
RUN git clone --depth 1 --branch "${WALG_VERSION}" https://github.com/wal-g/wal-g.git /src/wal-g
WORKDIR /src/wal-g
RUN CGO_ENABLED=0 go build -ldflags "-s -w" -o /out/wal-g ./main/pg

FROM postgres:18-alpine
ARG TARGETARCH
ARG KOPIA_VERSION=0.23.1
RUN apk add --no-cache bash curl age aws-cli python3 tar \
  && ARCH="$(case "${TARGETARCH:-amd64}" in arm64) echo arm64 ;; *) echo x64 ;; esac)" \
  && curl -fsSL "https://github.com/kopia/kopia/releases/download/v${KOPIA_VERSION}/kopia-${KOPIA_VERSION}-linux-${ARCH}.tar.gz" \
     | tar -xz -C /usr/local/bin --strip-components=1 "kopia-${KOPIA_VERSION}-linux-${ARCH}/kopia" \
  && chmod 0755 /usr/local/bin/kopia

COPY --from=walg-builder /out/wal-g /usr/local/bin/wal-g
RUN chmod 0755 /usr/local/bin/wal-g

WORKDIR /app
COPY backup.sh /app/backup.sh
RUN chmod 0555 /app/backup.sh

# The job holds the production database URL and bucket keys; it needs no root.
# The image's postgres user (uid 70) owns its home, /var/lib/postgresql.
USER postgres

# No long-running process: Railway's cron starts the container, runs this, and
# the container exits. A non-zero exit is the failure signal Railway shows.
CMD ["/app/backup.sh"]

# Off-platform Postgres backup cron (see backup.sh and railway-settings.toml).
# postgres:18 so pg_dump matches the Railway Postgres 18 server; a client older
# than the server refuses to dump it.
FROM postgres:18-alpine

RUN apk add --no-cache bash curl age aws-cli python3

WORKDIR /app
COPY backup.sh /app/backup.sh
RUN chmod 0555 /app/backup.sh

# The job holds the production database URL and bucket keys; it needs no root.
# The image's postgres user (uid 70) owns its home, /var/lib/postgresql.
USER postgres

# No long-running process: Railway's cron starts the container, runs this, and
# the container exits. A non-zero exit is the failure signal Railway shows.
CMD ["/app/backup.sh"]

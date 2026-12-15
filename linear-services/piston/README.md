# Piston (code runner)

Piston powers Go/Python/Java/TypeScript execution from the learning hub's bounded
same-origin proxy (`/__runner/api/v2`). The browser never sees the upstream host;
`CODE_RUNNER_URL` is set on `linear-pad-learning-hub` at runtime.

## Railway status

**Do not deploy Piston to Railway.** Isolate needs cgroup v2 and a privileged
container; Railway's runtime blocks both. Production runner hosting is Linode
via `make piston-linode-deploy`. The deprecated Railway stub (`linear-private/linear-bits/linear-services/piston/scripts/railway-deploy.sh`) exits immediately
if invoked.

## What's here

| Path | Purpose |
|------|---------|
| `Dockerfile` | Wrapper around `ghcr.io/engineer-man/piston` with healthcheck |
| `scripts/linode-deploy.sh` | Linode/Akamai VPS: privileged Piston + Caddy HTTPS + hub wire |
| `scripts/install-runtimes.sh` | One-time Go/Python/Java/TypeScript runtime install |
| `runtime-versions.env` | Canonical exact Go/Java/Python/TypeScript production versions |
| `execution-policy.json` | Canonical 8s/3s compile/run and 512/128 MiB memory limits |
| `upstream-image.txt` | Canonical immutable upstream image reference |

## Recommended: Linode / Akamai Cloud

```bash
export LINODE_TOKEN=…   # https://cloud.linode.com/profile/tokens (Linodes + SSH Keys)
make piston-linode-deploy
# ≡ ./linear-services/piston/scripts/linode-deploy.sh
```

The script:

1. Creates `linear-pad-piston` (`g6-standard-2` = 2 vCPU / 4 GB, region `us-east`)
2. Installs Docker + Caddy, runs privileged Piston bound to localhost
3. Serves HTTPS (default `<ip>.sslip.io`, or set `PISTON_DOMAIN=runner.linearbits.com`)
4. Installs and verifies the exact production runtimes from `runtime-versions.env`
5. Checks execution and sandbox limits through HTTPS before wiring the Learn hub

The privileged image is digest-pinned in every runtime path. To review an
upstream update without changing files, run:

```bash
./linear-services/piston/scripts/update-image-pin.sh
```

After reviewing the upstream image changes, apply the resolved digest and check
all runtime manifests with:

```bash
./linear-services/piston/scripts/update-image-pin.sh --apply
./linear-services/piston/scripts/check-image-pin.sh
```

Runtime installs also fail closed on version drift: Go 1.16.2, Java 15.0.2,
Python 3.12.0, and TypeScript 5.0.3. Local release gates (`make check` and
`npm run check:runner-compat-attestation --workspace=web -- --explain`)
read the same contract so generated runner programs cannot pass only on a newer
compiler or interpreter. Run
`npm run check:runner-production-compat --workspace=web -- --write-attestation`
only when `--explain` reports `must`. Operators can also start the digest-pinned privileged
image, execute every language, and probe the production timeout and run-memory
limits with `linear-services/piston/scripts/smoke-runtime-policy.mjs` before
accepting release evidence.

```bash
make piston-linode-destroy   # tear down the Linode
```

## Self-hosting elsewhere

Use a dedicated Linux Docker host with privileged containers and cgroup v2.
Bind the raw Piston API to loopback and install its packages from that host.
Start the daemon with `execution-policy.json` as its own ceiling, as
`linode-deploy.sh` does: Piston only refuses a request limit above its
configured one, and its memory limits default to unlimited. Its output cap
defaults to 1024 characters per stream, far below a judge suite's output:
`PISTON_OUTPUT_MAX_SIZE=262144` matches the Learn edge's 256 KiB response cap.

```bash
docker build -t piston linear-services/piston
docker run -d --name linear-pad-piston --privileged --tmpfs /tmp:exec \
  -e PISTON_COMPILE_TIMEOUT=8000 -e PISTON_COMPILE_CPU_TIME=8000 \
  -e PISTON_RUN_TIMEOUT=3000 -e PISTON_RUN_CPU_TIME=3000 \
  -e PISTON_COMPILE_MEMORY_LIMIT=536870912 -e PISTON_RUN_MEMORY_LIMIT=134217728 \
  -e PISTON_DISABLE_NETWORKING=true -e PISTON_OUTPUT_MAX_SIZE=262144 \
  -p 127.0.0.1:2000:2000 -v piston-packages:/piston/packages piston
./linear-services/piston/scripts/install-runtimes.sh http://127.0.0.1:2000
node linear-services/piston/scripts/smoke-runtime-policy.mjs http://127.0.0.1:2000
```

From a separate Learn host, use an authenticated HTTPS gateway in front of that
loopback address. Require the gateway bearer token for execution and runtime
discovery, and keep package installation local. Set `CODE_RUNNER_URL` to the
gateway's HTTPS `/api/v2` URL and `CODE_RUNNER_AUTH_TOKEN` to that gateway token
in the Learn server's runtime environment. See the
[runner setup](../../docs/code-run.md#runner-keys-for-a-fresh-deployment)
for the matching Pad API credentials.

For local dev, Vite loads `CODE_RUNNER_*` from `.local/piston-linode/state.env`
(written by this script) and proxies `/__runner` the same way production does
(see [docs/code-run.md](../../docs/code-run.md)). `make piston-up` is only for
an optional offline Docker runner.

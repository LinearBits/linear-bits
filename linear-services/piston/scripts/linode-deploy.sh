#!/usr/bin/env bash
# Provision a Linode (Akamai) VPS and run privileged Piston for Learn.
# https://cloud.linode.com/linodes
#
# Prereqs:
#   - LINODE_TOKEN (Personal Access Token with Linodes + SSH Keys read/write)
#   - SSH public key at SSH_PUBKEY (default: ~/.ssh/id_ed25519.pub)
#   - railway CLI logged in (to wire CODE_RUNNER_URL), unless --skip-wire
#   - Node.js for the execution and sandbox-policy smoke checks
#
# Usage:
#   export LINODE_TOKEN=…
#   ./scripts/linode-deploy.sh
#   ./scripts/linode-deploy.sh --skip-wire
#   ./scripts/linode-deploy.sh --wire-only
#   ./scripts/linode-deploy.sh --rotate-token
#   ./scripts/linode-deploy.sh --destroy
#
# Env knobs:
#   LINODE_REGION     default: us-east
#   LINODE_TYPE       default: g6-standard-2 (2 vCPU / 4 GB)
#   PISTON_SERVER_NAME  default: linear-pad-piston
#   PISTON_DOMAIN       e.g. runner.linearbits.com (default: <ip>.sslip.io)
#   CODE_RUNNER_AUTH_TOKEN  optional; generated if unset
#   RUNNER_SESSION_SECRET   optional; generated if unset, distinct per environment
#   PISTON_RAILWAY_ENVIRONMENT  development or production (default: production)
#   SSH_PUBKEY          path to public key
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PAD_ROOT="$(cd "$ROOT/../.." && pwd)"
API="https://api.linode.com/v4"

SERVER_NAME="${PISTON_SERVER_NAME:-linear-pad-piston}"
REGION="${LINODE_REGION:-us-east}"
TYPE="${LINODE_TYPE:-g6-standard-2}"
IMAGE="${LINODE_IMAGE:-linode/ubuntu24.04}"
SSH_PUBKEY="${SSH_PUBKEY:-$HOME/.ssh/id_ed25519.pub}"
HUB_SERVICE="linear-pad-learning-hub"
RAILWAY_TARGET_ENVIRONMENT="${PISTON_RAILWAY_ENVIRONMENT:-production}"
SSH_USER="root"
SSH_OPTS=(-o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 -o ServerAliveInterval=15)
PISTON_CONTAINER_MEMORY="${PISTON_CONTAINER_MEMORY:-3g}"
PISTON_CONTAINER_PIDS_LIMIT="${PISTON_CONTAINER_PIDS_LIMIT:-512}"

SKIP_WIRE=false
DESTROY=false
WIRE_ONLY=false
ROTATE_TOKEN=false

case "$RAILWAY_TARGET_ENVIRONMENT" in
  development|production) ;;
  *)
    echo "PISTON_RAILWAY_ENVIRONMENT must be development or production." >&2
    exit 1
    ;;
esac

usage() {
  cat <<'EOF'
Usage:
  ./scripts/linode-deploy.sh                 # create VPS + Piston + HTTPS + wire hub
  ./scripts/linode-deploy.sh --wire-only     # re-wire Railway from existing VPS
  ./scripts/linode-deploy.sh --skip-wire     # provision/deploy, do not touch Railway
  ./scripts/linode-deploy.sh --rotate-token  # rotate bearer token on an existing VPS
  ./scripts/linode-deploy.sh --destroy       # delete linear-pad-piston Linode
EOF
}

for arg in "$@"; do
  case "$arg" in
    --skip-wire) SKIP_WIRE=true ;;
    --wire-only) WIRE_ONLY=true ;;
    --rotate-token) ROTATE_TOKEN=true ;;
    --destroy) DESTROY=true ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; usage >&2; exit 1 ;;
  esac
done

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Missing required command: $1" >&2
    exit 1
  }
}

need_cmd curl
need_cmd ssh
need_cmd python3
need_cmd openssl
if [[ "$DESTROY" != true ]]; then need_cmd node; fi

TOKEN_FILE="${LINODE_TOKEN_FILE:-$PAD_ROOT/.local/linode.token}"
if [[ -z "${LINODE_TOKEN:-}" && -f "$TOKEN_FILE" ]]; then
  LINODE_TOKEN="$(tr -d '[:space:]' <"$TOKEN_FILE")"
  echo "==> Loaded LINODE_TOKEN from $TOKEN_FILE"
fi
if [[ -z "${LINODE_TOKEN:-}" ]]; then
  echo "LINODE_TOKEN is not set." >&2
  echo "Create a Personal Access Token at https://cloud.linode.com/profile/tokens" >&2
  echo "(scopes: Linodes Read/Write, SSH Keys Read/Write), then either:" >&2
  echo "  export LINODE_TOKEN=…" >&2
  echo "  # or: printf %s '…' > $TOKEN_FILE && chmod 600 $TOKEN_FILE" >&2
  exit 1
fi
export LINODE_TOKEN

api() {
  local method="$1"
  local path="$2"
  shift 2
  local tmp status escaped_token
  tmp="$(mktemp)"
  escaped_token="${LINODE_TOKEN//\\/\\\\}"
  escaped_token="${escaped_token//\"/\\\"}"
  if ! status="$(printf 'header = "Authorization: Bearer %s"\n' "$escaped_token" | \
    curl -sS --connect-timeout 10 --max-time 60 -K - -o "$tmp" -w '%{http_code}' -X "$method" \
      -H 'Content-Type: application/json' \
      -H 'Accept: application/json' \
      "$@" \
      "${API}${path}")"; then
    rm -f "$tmp"
    return 1
  fi
  if [[ "$status" -lt 200 || "$status" -ge 300 ]]; then
    echo "Linode API $method $path failed (HTTP $status):" >&2
    cat "$tmp" >&2 || true
    rm -f "$tmp"
    return 1
  fi
  cat "$tmp"
  rm -f "$tmp"
}

# The instance JSON, or nothing when no Linode carries the label. A failed API
# call fails here: read as "not found", it made --destroy report success while
# the VPS kept running, and a deploy tried to create a second one.
server_json() {
  local listing
  listing="$(api GET '/linode/instances?page_size=100')" || return 1
  python3 -c '
import json,sys
want=sys.argv[1]
data=json.load(sys.stdin)
for item in data.get("data") or []:
    if item.get("label")==want:
        json.dump(item, sys.stdout); raise SystemExit
' "$SERVER_NAME" <<<"$listing"
}

server_id() {
  local item
  item="$(server_json)" || return 1
  [[ -n "$item" ]] || return 0
  python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])' <<<"$item"
}

server_ip() {
  local item
  item="$(server_json)" || return 1
  [[ -n "$item" ]] || return 0
  python3 -c '
import json,sys
item=json.load(sys.stdin)
ips=item.get("ipv4") or []
print(ips[0] if ips else "")
' <<<"$item"
}

if [[ "$DESTROY" == true ]]; then
  id="$(server_id)"
  if [[ -n "$id" ]]; then
    echo "==> Deleting Linode $SERVER_NAME (id=$id)..."
    api DELETE "/linode/instances/$id" >/dev/null
    echo "Deleted."
  else
    echo "Linode $SERVER_NAME does not exist."
  fi
  exit 0
fi

PISTON_IMAGE_FILE="$ROOT/upstream-image.txt"
[[ -f "$PISTON_IMAGE_FILE" ]] || { echo "Missing $PISTON_IMAGE_FILE" >&2; exit 1; }
PISTON_IMAGE="$(tr -d '[:space:]' <"$PISTON_IMAGE_FILE")"
if [[ ! "$PISTON_IMAGE" =~ ^ghcr\.io/engineer-man/piston@sha256:[a-f0-9]{64}$ ]]; then
  echo "Piston image is not pinned to an immutable GHCR digest: $PISTON_IMAGE" >&2
  exit 1
fi
RUNTIME_CONTRACT_FILE="$ROOT/runtime-versions.env"
[[ -f "$RUNTIME_CONTRACT_FILE" ]] || { echo "Missing $RUNTIME_CONTRACT_FILE" >&2; exit 1; }
. "$RUNTIME_CONTRACT_FILE"

# Piston refuses only a request limit ABOVE its configured one, and its memory
# limits default to unlimited (-1), so the daemon accepted any memory a caller
# holding the bearer token asked for (or omitted). Start it with the canonical
# policy as its own ceiling; the clients already send exactly these values.
piston_limit_env() {
  python3 - "$ROOT/execution-policy.json" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as handle:
    policy = json.load(handle)
limits = {
    "PISTON_COMPILE_TIMEOUT": "compileTimeoutMs",
    "PISTON_COMPILE_CPU_TIME": "compileTimeoutMs",
    "PISTON_RUN_TIMEOUT": "runTimeoutMs",
    "PISTON_RUN_CPU_TIME": "runTimeoutMs",
    "PISTON_COMPILE_MEMORY_LIMIT": "compileMemoryBytes",
    "PISTON_RUN_MEMORY_LIMIT": "runMemoryBytes",
}
pairs = []
for name, key in limits.items():
    value = policy.get(key)
    if type(value) is not int or value <= 0:
        sys.exit(f"execution-policy.json {key} must be a positive integer")
    pairs.append(f"{name}={value}")
pairs.append("PISTON_DISABLE_NETWORKING=true")
print(" ".join(pairs))
PY
}
PISTON_LIMIT_ENV="$(piston_limit_env)"
# Piston truncates each of stdout/stderr at 1024 characters by default and
# reports OL, which the judge treats as a retryable sandbox fault. A full judge
# suite (hidden large-n cases included) prints far more than that, so the
# per-stream ceiling matches the edge response cap (256 KiB, docs/code-run.md).
PISTON_OUTPUT_MAX_SIZE=262144
PISTON_LIMIT_ENV+=" PISTON_OUTPUT_MAX_SIZE=$PISTON_OUTPUT_MAX_SIZE"

sslip_domain() {
  local ip="$1"
  echo "${ip//./-}.sslip.io"
}

wait_for_ssh() {
  local ip="$1"
  local i
  echo "==> Waiting for SSH on $ip..."
  for i in $(seq 1 72); do
    if ssh "${SSH_OPTS[@]}" -o BatchMode=yes "$SSH_USER@$ip" 'true' 2>/dev/null; then
      echo "    SSH ready."
      return 0
    fi
    sleep 5
  done
  echo "SSH did not become ready on $ip" >&2
  exit 1
}

remote() {
  local ip="$1"
  shift
  ssh "${SSH_OPTS[@]}" "$SSH_USER@$ip" "$@"
}

validate_auth_token() {
  local token="$1"
  if [[ ! "$token" =~ ^[A-Za-z0-9._-]+$ ]]; then
    echo "Invalid CODE_RUNNER_AUTH_TOKEN: must match ^[A-Za-z0-9._-]+$" >&2
    exit 1
  fi
}

generate_auth_token() {
  if [[ -n "${CODE_RUNNER_AUTH_TOKEN:-}" ]]; then
    validate_auth_token "$CODE_RUNNER_AUTH_TOKEN"
    echo "$CODE_RUNNER_AUTH_TOKEN"
    return
  fi
  openssl rand -hex 32
}

generate_session_secret() {
  if [[ -n "${RUNNER_SESSION_SECRET:-}" ]]; then
    echo "$RUNNER_SESSION_SECRET"
    return
  fi
  openssl rand -hex 32
}

generate_root_pass() {
  # Linode requires a root password even when authorized_keys are set.
  openssl rand -base64 32 | tr -d '/+=' | head -c 32
}

write_remote_stack() {
  local ip="$1"
  local domain="$2"
  local auth="$3"
  local caddy_b64
  validate_auth_token "$auth"
  # Build Caddyfile locally so the remote script has no nested heredocs.
  caddy_b64="$(DOMAIN="$domain" AUTH="$auth" python3 - <<'PY'
import base64, os, re, sys
domain = os.environ["DOMAIN"].strip()
auth = os.environ["AUTH"]
if not re.fullmatch(r"[A-Za-z0-9.-]+", domain):
    sys.exit("Invalid Piston domain for Caddyfile")
if not re.fullmatch(r"[A-Za-z0-9._-]+", auth):
    sys.exit("Invalid Piston auth token for Caddyfile (must match ^[A-Za-z0-9._-]+$)")
body = f"""{domain} {{
	encode gzip
	@api path /api/*
	handle @api {{
		@denied not header Authorization \"Bearer {auth}\"
		respond @denied \"Unauthorized\" 401
		@unsupported not path /api/v2/execute /api/v2/runtimes
		respond @unsupported \"Not found\" 404
		reverse_proxy 127.0.0.1:2000
	}}
	respond \"linear-pad piston\" 200
}}
"""
print(base64.b64encode(body.encode()).decode())
PY
)"
  # Stream secrets and configuration over ssh stdin so neither local nor remote
  # process argv ever exposes CADDY_B64 or AUTH.
  {
    printf 'CADDY_B64=%q\n' "$caddy_b64"
    printf 'AUTH=%q\n' "$auth"
    printf 'PISTON_IMAGE=%q\n' "$PISTON_IMAGE"
    printf 'PISTON_LIMIT_ENV=%q\n' "$PISTON_LIMIT_ENV"
    printf 'PISTON_CONTAINER_MEMORY=%q\n' "$PISTON_CONTAINER_MEMORY"
    printf 'PISTON_CONTAINER_PIDS_LIMIT=%q\n' "$PISTON_CONTAINER_PIDS_LIMIT"
    cat <<'REMOTE'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

echo "==> Waiting for cloud-init / apt locks..."
cloud-init status --wait >/dev/null 2>&1 || true
i=0
while fuser /var/lib/apt/lists/lock >/dev/null 2>&1 \
  || fuser /var/lib/dpkg/lock-frontend >/dev/null 2>&1 \
  || fuser /var/lib/dpkg/lock >/dev/null 2>&1 \
  || pgrep -x apt-get >/dev/null 2>&1 \
  || pgrep -x dpkg >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -ge 90 ]; then
    echo "Timed out waiting for apt locks" >&2
    exit 1
  fi
  sleep 5
done

echo "==> Installing Docker + Caddy..."
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg debian-keyring debian-archive-keyring apt-transport-https

if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  . /etc/os-release
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu %s stable\n' \
    "$(dpkg --print-architecture)" "$VERSION_CODENAME" > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi

if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq
  apt-get install -y -qq caddy
fi

if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null 2>&1 || true
  ufw allow 80/tcp >/dev/null 2>&1 || true
  ufw allow 443/tcp >/dev/null 2>&1 || true
  ufw --force enable >/dev/null 2>&1 || true
fi

echo "==> Starting privileged Piston..."
docker volume create piston-packages >/dev/null
docker pull "$PISTON_IMAGE"
docker rm -f piston >/dev/null 2>&1 || true
limit_args=()
for pair in $PISTON_LIMIT_ENV; do
  limit_args+=(-e "$pair")
done
run_piston_container() {
  docker run -d --name piston --restart unless-stopped --privileged \
    --memory "$PISTON_CONTAINER_MEMORY" \
    --pids-limit "$PISTON_CONTAINER_PIDS_LIMIT" \
    "${limit_args[@]}" \
    -v piston-packages:/piston/packages \
    --tmpfs /tmp:exec,size=512m \
    -p 127.0.0.1:2000:2000 \
    "$PISTON_IMAGE"
}
# Retry once if a race leaves the name taken.
if ! run_piston_container; then
  docker rm -f piston >/dev/null 2>&1 || true
  run_piston_container
fi

install -d -m 0755 /etc/caddy
umask 077
printf '%s' "$CADDY_B64" | base64 -d > /etc/caddy/Caddyfile
if getent group caddy >/dev/null 2>&1; then
  chown root:caddy /etc/caddy/Caddyfile
  chmod 640 /etc/caddy/Caddyfile
else
  chmod 644 /etc/caddy/Caddyfile
fi
systemctl enable --now caddy
systemctl reload caddy || systemctl restart caddy
printf '%s\n' "$AUTH" > /root/.linear-pad-piston-bearer
chmod 600 /root/.linear-pad-piston-bearer

echo "==> Waiting for Piston runtimes endpoint..."
i=0
while ! curl -sf http://127.0.0.1:2000/api/v2/runtimes >/dev/null; do
  i=$((i + 1))
  if [ "$i" -ge 36 ]; then
    echo "Piston did not become ready" >&2
    docker logs piston 2>&1 | tail -n 50 >&2 || true
    exit 1
  fi
  sleep 5
done
echo "    Piston is up."
REMOTE
  } | remote "$ip" 'bash -s'
}

install_runtimes_remote() {
  local ip="$1"
  echo "==> Installing language runtimes (this can take several minutes)..."
  remote "$ip" env \
    "PISTON_GO_VERSION=$PISTON_GO_VERSION" \
    "PISTON_JAVA_VERSION=$PISTON_JAVA_VERSION" \
    "PISTON_PYTHON_VERSION=$PISTON_PYTHON_VERSION" \
    "PISTON_TYPESCRIPT_VERSION=$PISTON_TYPESCRIPT_VERSION" \
    'bash -s' <<'REMOTE'
set -euo pipefail
BASE_URL=http://127.0.0.1:2000
runtime_specs=(
  "go=$PISTON_GO_VERSION"
  "java=$PISTON_JAVA_VERSION"
  "python=$PISTON_PYTHON_VERSION"
  "typescript=$PISTON_TYPESCRIPT_VERSION"
)
for spec in "${runtime_specs[@]}"; do
  lang="${spec%%=*}"
  version="${spec#*=}"
  echo "==> Ensuring $lang $version..."
  # Piston returns HTTP 500 {"message":"Already installed"} when present — treat as ok.
  body="$(mktemp)"
  code="$(curl -sS --connect-timeout 10 --max-time 900 -o "$body" -w '%{http_code}' -X POST "$BASE_URL/api/v2/packages" \
    -H 'Content-Type: application/json' \
    -d "{\"language\":\"$lang\",\"version\":\"$version\"}" || true)"
  msg="$(python3 -c 'import json,sys
try:
  print(json.load(open(sys.argv[1])).get("message",""))
except Exception:
  print("")' "$body" 2>/dev/null || true)"
  if [ "$code" = "200" ] || [ "$code" = "201" ] || [ "$msg" = "Already installed" ]; then
    echo "    $lang $version ok ($code ${msg:-installed})"
  else
    echo "Failed installing $lang $version (HTTP $code): $(cat "$body")" >&2
    rm -f "$body"
    exit 1
  fi
  rm -f "$body"
done
echo "==> Installed runtimes:"
curl -sf "$BASE_URL/api/v2/runtimes"
echo
REMOTE
}

wire_railway() {
  local url="$1"
  local auth="$2"
  local session_secret="$3"
  local app_service="${APP_SERVICE:-linearbits-app}"
  need_cmd railway
  echo "==> Wiring the code runner on $app_service ($RAILWAY_TARGET_ENVIRONMENT)..."
  (
    cd "$PAD_ROOT"
    railway variables set "CODE_RUNNER_URL=$url" --project linear-pad-learn \
      --environment "$RAILWAY_TARGET_ENVIRONMENT" --service "$app_service" --skip-deploys >/dev/null
    printf '%s' "$auth" | railway variables set CODE_RUNNER_AUTH_TOKEN --stdin \
      --project linear-pad-learn --environment "$RAILWAY_TARGET_ENVIRONMENT" --service "$app_service" \
      --skip-deploys >/dev/null
    printf '%s' "$session_secret" | railway variables set RUNNER_SESSION_SECRET --stdin \
      --project linear-pad-learn --environment "$RAILWAY_TARGET_ENVIRONMENT" --service "$app_service" \
      --skip-deploys >/dev/null
  )
  echo "    CODE_RUNNER_URL=$url"
}

verify_runner() {
  local url="$1"
  local auth="$2"
  echo "==> Verifying HTTPS runner execution and sandbox policy..."
  PISTON_SMOKE_AUTH_TOKEN="$auth" node "$ROOT/scripts/smoke-runtime-policy.mjs" "${url%/api/v2}"
}

create_linode() {
  local pubkey root_pass payload_file rc=0
  pubkey="$(tr -d '\n' <"$SSH_PUBKEY")"
  root_pass="$(generate_root_pass)"
  payload_file="$(umask 077 && mktemp)"
  REGION="$REGION" TYPE="$TYPE" SERVER_NAME="$SERVER_NAME" IMAGE="$IMAGE" ROOT_PASS="$root_pass" PUBKEY="$pubkey" \
    python3 - <<'PY' >"$payload_file"
import json, os
print(json.dumps({
  "region": os.environ["REGION"],
  "type": os.environ["TYPE"],
  "label": os.environ["SERVER_NAME"],
  "image": os.environ["IMAGE"],
  "root_pass": os.environ["ROOT_PASS"],
  "authorized_keys": [os.environ["PUBKEY"]],
  "tags": ["linear-pad", "piston"],
  "booted": True,
}))
PY
  api POST '/linode/instances' --data-binary @"$payload_file" >/dev/null || rc=$?
  rm -f "$payload_file"
  return "$rc"
}

wait_for_running() {
  local i status
  echo "==> Waiting for Linode to reach running..."
  for i in $(seq 1 60); do
    status="$(server_json | python3 -c 'import json,sys; print(json.load(sys.stdin).get("status",""))' 2>/dev/null || true)"
    if [[ "$status" == "running" ]]; then
      echo "    status=running"
      return 0
    fi
    sleep 5
  done
  echo "Linode did not reach running status." >&2
  exit 1
}

# --- main ---

if [[ ! -f "$SSH_PUBKEY" ]]; then
  echo "SSH public key not found at $SSH_PUBKEY" >&2
  exit 1
fi

if [[ "$WIRE_ONLY" == true ]]; then
  IP="$(server_ip)"
  [[ -n "$IP" ]] || { echo "Linode $SERVER_NAME not found." >&2; exit 1; }
  DOMAIN="${PISTON_DOMAIN:-$(sslip_domain "$IP")}"
  URL="https://${DOMAIN}/api/v2"
  wait_for_ssh "$IP"
  if [[ -n "${CODE_RUNNER_AUTH_TOKEN:-}" ]]; then
    AUTH_TOKEN="$CODE_RUNNER_AUTH_TOKEN"
  else
    AUTH_TOKEN="$(remote "$IP" 'tr -d "[:space:]" < /root/.linear-pad-piston-bearer' 2>/dev/null || true)"
  fi
  [[ -n "$AUTH_TOKEN" ]] || {
    echo "No CODE_RUNNER_AUTH_TOKEN; set it or ensure /root/.linear-pad-piston-bearer exists on the VPS." >&2
    exit 1
  }
  validate_auth_token "$AUTH_TOKEN"
  SESSION_SECRET="$(generate_session_secret)"
  verify_runner "$URL" "$AUTH_TOKEN"
  wire_railway "$URL" "$AUTH_TOKEN" "$SESSION_SECRET"
  exit 0
fi

if [[ -n "${CODE_RUNNER_AUTH_TOKEN:-}" ]]; then
  validate_auth_token "$CODE_RUNNER_AUTH_TOKEN"
fi
SESSION_SECRET="$(generate_session_secret)"
LOCAL_SESSION_SECRET="$(openssl rand -hex 32)"

echo "==> Using Linode type=$TYPE region=$REGION image=$IMAGE"

EXISTING_ID="$(server_id)"
if [[ -z "$EXISTING_ID" ]]; then
  echo "==> Creating Linode $SERVER_NAME..."
  create_linode
else
  echo "==> Linode $SERVER_NAME already exists — updating stack in place."
fi

wait_for_running
IP="$(server_ip)"
[[ -n "$IP" ]] || { echo "Could not resolve Linode IP." >&2; exit 1; }
echo "==> Server IP: $IP"

DOMAIN="${PISTON_DOMAIN:-$(sslip_domain "$IP")}"
URL="https://${DOMAIN}/api/v2"
echo "==> Public runner URL: $URL"

wait_for_ssh "$IP"
if [[ -n "${CODE_RUNNER_AUTH_TOKEN:-}" ]]; then
  AUTH_TOKEN="$CODE_RUNNER_AUTH_TOKEN"
elif [[ -n "$EXISTING_ID" && "$ROTATE_TOKEN" != true ]]; then
  EXISTING_TOKEN="$(remote "$IP" 'tr -d "[:space:]" < /root/.linear-pad-piston-bearer' 2>/dev/null || true)"
  if [[ -n "$EXISTING_TOKEN" ]]; then
    AUTH_TOKEN="$EXISTING_TOKEN"
    echo "==> Preserving existing Piston bearer token from VPS (pass --rotate-token to rotate)."
  else
    AUTH_TOKEN="$(generate_auth_token)"
  fi
else
  AUTH_TOKEN="$(generate_auth_token)"
fi
validate_auth_token "$AUTH_TOKEN"
export CODE_RUNNER_AUTH_TOKEN="$AUTH_TOKEN"
write_remote_stack "$IP" "$DOMAIN" "$AUTH_TOKEN"
install_runtimes_remote "$IP"

echo "==> Waiting for HTTPS certificate on $DOMAIN..."
for i in $(seq 1 36); do
  if printf 'header = "Authorization: Bearer %s"\n' "$AUTH_TOKEN" | \
    curl -sf --connect-timeout 10 --max-time 20 -K - "${URL%/}/runtimes" >/dev/null 2>&1; then
    break
  fi
  sleep 5
  if [[ "$i" -eq 36 ]]; then
    echo "HTTPS runner not reachable yet; check ACME on the VPS." >&2
    remote "$IP" 'journalctl -u caddy -n 40 --no-pager; docker ps; docker logs piston 2>&1 | tail -30' || true
    exit 1
  fi
done

verify_runner "$URL" "$AUTH_TOKEN"

if [[ "$SKIP_WIRE" != true ]]; then
  wire_railway "$URL" "$AUTH_TOKEN" "$SESSION_SECRET"
else
  echo "==> Skipping Railway wire (--skip-wire)."
  echo "    Manually set:"
  echo "      railway variables set CODE_RUNNER_URL=$URL --project linear-pad-learn --environment $RAILWAY_TARGET_ENVIRONMENT --service $HUB_SERVICE --skip-deploys"
  echo "      printf '%s' \"\$CODE_RUNNER_AUTH_TOKEN\" | railway variables set CODE_RUNNER_AUTH_TOKEN --stdin --project linear-pad-learn --environment $RAILWAY_TARGET_ENVIRONMENT --service $HUB_SERVICE --skip-deploys"
  echo "      Set the same RUNNER_SESSION_SECRET on linear-pad-backend and $HUB_SERVICE before deploying the pair."
fi

STATE_DIR="$PAD_ROOT/.local/piston-linode"
mkdir -p "$STATE_DIR"
umask 077
cat >"$STATE_DIR/state.env" <<EOF
PISTON_SERVER_NAME=$SERVER_NAME
PISTON_IP=$IP
PISTON_DOMAIN=$DOMAIN
CODE_RUNNER_URL=$URL
CODE_RUNNER_AUTH_TOKEN=$AUTH_TOKEN
RUNNER_SESSION_SECRET=$LOCAL_SESSION_SECRET
CODE_RUNNER_MAX_CONCURRENT=6
LINODE_TYPE=$TYPE
LINODE_REGION=$REGION
PISTON_IMAGE=$PISTON_IMAGE
EOF
printf '%s' "$AUTH_TOKEN" >"$STATE_DIR/auth.token"
chmod 600 "$STATE_DIR/state.env" "$STATE_DIR/auth.token" 2>/dev/null || true

echo ""
echo "==> Done."
echo "    VPS:     $SERVER_NAME ($IP) type=$TYPE region=$REGION"
echo "    Runner:  $URL"
echo "    Hub vars: CODE_RUNNER_URL + CODE_RUNNER_AUTH_TOKEN + RUNNER_SESSION_SECRET"
echo "    Local:   Vite loads $STATE_DIR/state.env for /__runner (restart learn after deploy)"
echo "    Destroy: LINODE_TOKEN=… $0 --destroy"
echo "    Console: https://cloud.linode.com/linodes"

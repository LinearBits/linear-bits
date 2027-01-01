.DEFAULT_GOAL := help

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

LEARNING_HUB_DIR := web
NPM := npm --prefix $(LEARNING_HUB_DIR)
NPM_ROOT := npm
GO := go
UV := uv
BACKEND_DIR := backend
ERP_BACKEND_DIR := ../linear-erp/backend
ERP_GO_PACKAGE := github.com/LinearBits/linear-erp
JOBS_BACKEND_DIR := ../linear-job/backend
# LINEARBITS_PROFILE says what the API links (docs/BUILD.md#build-profiles):
#   full: Linear ERP and Linear Jobs embedded. Both sibling checkouts are required.
#   oss:  the open-source API (no_erp no_jobs). Builds from a clean clone of this repository.
# A source export strips the sibling Go modules, even when the web build needs
# their checkouts. Only select the embedded profile for a host that imports them.
SIBLING_MODULES := $(shell grep -Ec 'github[.]com/LinearBits/linear-(erp|job)"?[[:space:]]' $(BACKEND_DIR)/go.mod)
# A checkout with only one of them is an error, so it never silently builds a half product.
ERP_CHECKOUT := $(if $(wildcard $(ERP_BACKEND_DIR)/go.mod),erp,)
JOBS_CHECKOUT := $(if $(wildcard $(JOBS_BACKEND_DIR)/go.mod),jobs,)
ifeq ($(strip $(LINEARBITS_PROFILE)),)
ifeq ($(SIBLING_MODULES),0)
LINEARBITS_PROFILE := oss
else ifeq ($(ERP_CHECKOUT)$(JOBS_CHECKOUT),erpjobs)
LINEARBITS_PROFILE := full
else ifeq ($(ERP_CHECKOUT)$(JOBS_CHECKOUT),)
LINEARBITS_PROFILE := oss
else
$(error Only one of ../linear-erp and ../linear-job is checked out. Check out both (node scripts/workspace/sync-workspace.mjs), or build the open-source API with LINEARBITS_PROFILE=oss)
endif
endif
ifeq ($(LINEARBITS_PROFILE),full)
ifeq ($(SIBLING_MODULES),0)
$(error LINEARBITS_PROFILE=full needs the ERP and Jobs dependencies in backend/go.mod. A standalone source export uses LINEARBITS_PROFILE=oss)
endif
ifneq ($(ERP_CHECKOUT)$(JOBS_CHECKOUT),erpjobs)
$(error LINEARBITS_PROFILE=full needs ../linear-erp and ../linear-job checked out beside this repository (node scripts/workspace/sync-workspace.mjs))
endif
ERP_BACKEND_PRESENT := yes
JOBS_BACKEND_PRESENT := yes
else ifeq ($(LINEARBITS_PROFILE),oss)
ERP_BACKEND_PRESENT :=
JOBS_BACKEND_PRESENT :=
else
$(error LINEARBITS_PROFILE must be full or oss, not "$(LINEARBITS_PROFILE)")
endif
ERP_BUILD_TAG := $(if $(ERP_BACKEND_PRESENT),erp_embedded,no_erp)
JOBS_BUILD_TAG := $(if $(JOBS_BACKEND_PRESENT),jobs_embedded,no_jobs)
SERVICES_DIR := linear-services
HOCUSPOCUS_SERVICE_DIR := $(SERVICES_DIR)/hocuspocus
DOCKER_COMPOSE := docker compose
# The resume parser UI is the Linear Jobs screen at /jobs/resume-parser; only its NLP API runs separately.
RESUME_PARSER_HUB_DIR := ml
RESUME_PARSER_BACKEND_DIR := $(RESUME_PARSER_HUB_DIR)/services/resume
PAD_ML_ROOT := ml
PAD_ML_PORT := 8092
IN_REPO_BACKEND_MODULES := $(if $(wildcard go.work),$(shell awk '/^[[:space:]]+\.\//{sub(/^[[:space:]]+\.\//,""); if($$0=="backend") print "."; else if($$0 ~ /^backend\//) {sub(/^backend\//,""); print} else print "../"$$0}' go.work),.)
BACKEND_MODULES := $(IN_REPO_BACKEND_MODULES) $(if $(ERP_BACKEND_PRESENT),../../linear-erp/backend,) $(if $(JOBS_BACKEND_PRESENT),../../linear-job/backend,)
# Extra arguments for the gate runner behind `make check`, e.g.
# GATE_ARGS=--list or GATE_ARGS='--from typecheck-all'. Taken from the command
# line only, so an inherited environment variable cannot shrink the gate.
ifneq ($(origin GATE_ARGS),command line)
GATE_ARGS :=
endif
LEARNING_HUB_PORT := 4321
BACKEND_PORT := 8070
JOBS_API_PORT := 8084
RESUME_PARSER_API_PORT := 8091
HOCUSPOCUS_PORT := 1234
PISTON_PORT := 2000
PROCESS_COMPOSE := process-compose
PROCESS_COMPOSE_WORKSPACE := process-compose.workspace.yaml
# process-compose HTTP API default is :8080 — keep it off the pad server (:8070).
PROCESS_COMPOSE_PORT := 19090
PROCESS_COMPOSE_SOCKET := .local/run/process-compose.workspace.sock
# --disable-dotenv: keep pad .env from leaking into sibling app processes
PROCESS_COMPOSE_FLAGS := -f $(PROCESS_COMPOSE_WORKSPACE) -p $(PROCESS_COMPOSE_PORT) -U -u $(PROCESS_COMPOSE_SOCKET) --disable-dotenv
PROCESS_COMPOSE_CLIENT_FLAGS := -p $(PROCESS_COMPOSE_PORT) -U -u $(PROCESS_COMPOSE_SOCKET)

# ANSI (no-op when stdout is not a TTY)
ifeq ($(shell test -t 1 && echo yes),yes)
  BOLD  := \033[1m
  DIM   := \033[2m
  CYAN  := \033[36m
  GREEN := \033[32m
  YELLOW:= \033[33m
  RESET := \033[0m
else
  BOLD  :=
  DIM   :=
  CYAN  :=
  GREEN :=
  YELLOW:=
  RESET :=
endif

##@ Help

help: ## Show all available commands (default)
	@printf '\n$(BOLD)Linear Pad$(RESET) — monorepo task runner\n'
	@printf '$(DIM)Run $(CYAN)make <target>$(RESET)$(DIM); URLs use localhost — use the Network URL from Vite for phones on LAN.$(RESET)\n\n'
	@awk 'BEGIN {FS = ":.*?## "} \
		/^##@/ { printf "\n$(BOLD)%s$(RESET)\n", substr($$0, 5); next } \
		/^[a-zA-Z0-9_.-]+:.*## / { printf "  $(CYAN)%-20s$(RESET) %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
	@printf '\n$(DIM)Quick start:$(RESET) $(CYAN)make install$(RESET) → $(CYAN)make start$(RESET)  $(DIM)(web :$(LEARNING_HUB_PORT) + Pad API :$(BACKEND_PORT), collab at /collab)$(RESET)\n'
	@printf '$(DIM)Learn + ML:$(RESET) $(CYAN)make dev-ml$(RESET)  $(DIM)(start + pad ML :$(PAD_ML_PORT) — recommendations, FSRS, echoes, local embeddings)$(RESET)\n'
	@printf '$(DIM)Workspace TUI:$(RESET) $(CYAN)make workspace-tui$(RESET)  $(DIM)(process-compose — learn + pad-api + hocuspocus + ML + piston; brew install f1bonacc1/tap/process-compose)$(RESET)\n'
	@printf '$(DIM)Full platform:$(RESET) $(CYAN)make dev-stack$(RESET)  $(DIM)(hub + Pad API, collab at /collab)$(RESET)\n'
	@printf '$(DIM)Games, company site, résumé parser, price tags, dev tools, Big O City, palaces, docs:$(RESET) $(CYAN)/erp/<id>$(RESET) $(DIM)on Learn :$(LEARNING_HUB_PORT)$(RESET)\n'
	@printf '$(DIM)Embedded suites:$(RESET) $(CYAN)/admin$(RESET) · $(CYAN)/jobs$(RESET) · $(CYAN)/erp/<id>$(RESET) on Learn :$(LEARNING_HUB_PORT) · $(CYAN)resume-parser-dev$(RESET) NLP API :$(RESUME_PARSER_API_PORT)\n\n'

##@ Setup

install: _require-node ## Install npm workspace dependencies (all apps + packages)
	node scripts/release/prepare-courses.mjs
	$(NPM_ROOT) install

##@ Development

community-dev: ## Install and run Learn, Pad API, catalog fixtures, and isolated local PostgreSQL
	@bash scripts/community-dev.sh

source-export: _require-node ## Create a private, history-free source archive from the current commit
	@set -e; umask 077; \
	revision=$$(git rev-parse --verify HEAD); \
	archive=".local/source-release/linear-pad-$${revision}.tar.gz"; \
	node scripts/prepare-source-export.mjs --revision "$$revision" --archive "$$archive"

start: dev-collab ## Run Learn and the Pad API (collab relay on the API)

dev-all: _require-node _require-go _require-deps _free-dev-ports ## Learning hub (:4321) + Pad API (:8070) without Hocuspocus
	@printf '\n$(BOLD)Starting full stack$(RESET)\n'
	@printf '  $(GREEN)Learning hub$(RESET)  http://localhost:$(LEARNING_HUB_PORT)  $(DIM)(Vite prints LAN URL for phones)$(RESET)\n'
	@printf '  $(GREEN)Backend$(RESET)   http://localhost:$(BACKEND_PORT)  $(DIM)(backend)$(RESET)\n'
	@printf '  $(DIM)For canvas Yjs collab use $(CYAN)make dev-collab$(RESET)$(DIM).$(RESET)\n'
	@printf '  $(DIM)Press Ctrl+C to stop both services.$(RESET)\n\n'
	@trap 'printf "\n$(YELLOW)Stopping…$(RESET)\n"; $(MAKE) --no-print-directory backend-stop; kill 0 2>/dev/null || true' INT TERM; \
	$(MAKE) --no-print-directory backend-dev & api_pid=$$!; \
	$(MAKE) --no-print-directory frontend-dev & vite_pid=$$!; \
	wait $$api_pid || exit $$?; \
	wait $$vite_pid

dev-collab: _require-node _require-go _require-deps hocuspocus-service-install _free-dev-ports ## Learning hub + Pad API, with the collab relay inside the API
	@printf '\n$(BOLD)Starting collab stack$(RESET)\n'
	@printf '  $(GREEN)Learning hub$(RESET)  http://localhost:$(LEARNING_HUB_PORT)\n'
	@printf '  $(GREEN)Backend$(RESET)     http://localhost:$(BACKEND_PORT)  $(DIM)(collab ws://localhost:$(BACKEND_PORT)/collab)$(RESET)\n'
	@printf '  $(DIM)Press Ctrl+C to stop both services.$(RESET)\n\n'
	@trap 'printf "\n$(YELLOW)Stopping…$(RESET)\n"; $(MAKE) --no-print-directory backend-stop; kill 0 2>/dev/null || true' INT TERM; \
	COLLAB_RELAY_EMBEDDED=true HOCUSPOCUS_ALLOW_INSECURE=true $(MAKE) --no-print-directory backend-dev & api_pid=$$!; \
	VITE_HOCUSPOCUS_URL=ws://localhost:$(BACKEND_PORT)/collab $(NPM) run dev & vite_pid=$$!; \
	wait $$api_pid || exit $$?; \
	wait $$vite_pid

dev-ml: _require-node _require-go _require-uv _require-deps hocuspocus-service-install _free-dev-ports _ensure-pad-ml-env ## Learn stack + Pad Python helpers (:8092)
	@printf '\n$(BOLD)Starting Learn + ML stack$(RESET)\n'
	@printf '  $(GREEN)Learning hub$(RESET)  http://localhost:$(LEARNING_HUB_PORT)\n'
	@printf '  $(GREEN)Backend$(RESET)     http://localhost:$(BACKEND_PORT)  $(DIM)(LINEAR_ML_PAD_BASE_URL → :$(PAD_ML_PORT))$(RESET)\n'
	@printf '  $(GREEN)Collab$(RESET)      ws://localhost:$(BACKEND_PORT)/collab\n'
	@printf '  $(GREEN)Pad ML$(RESET)      http://localhost:$(PAD_ML_PORT)\n'
	@printf '  $(DIM)Press Ctrl+C to stop all services.$(RESET)\n\n'
	@trap 'printf "\n$(YELLOW)Stopping…$(RESET)\n"; $(MAKE) --no-print-directory backend-stop; kill 0 2>/dev/null || true' INT TERM; \
	$(MAKE) --no-print-directory pad-ml-dev & \
	ready=0; for _ in {1..180}; do \
		if curl -fsS --max-time 2 http://127.0.0.1:$(PAD_ML_PORT)/healthz >/dev/null 2>&1; then ready=1; break; fi; \
		sleep 1; \
	done; \
	if [[ "$$ready" != 1 ]]; then printf '$(YELLOW)Pad ML did not become healthy.$(RESET)\n' >&2; exit 1; fi; \
	COLLAB_RELAY_EMBEDDED=true HOCUSPOCUS_ALLOW_INSECURE=true $(MAKE) --no-print-directory backend-dev & api_pid=$$!; \
	VITE_HOCUSPOCUS_URL=ws://localhost:$(BACKEND_PORT)/collab $(NPM) run dev & \
	wait $$api_pid || exit $$?; \
	wait

_ensure-pad-ml-env: ## Append LINEAR_ML_PAD_BASE_URL to pad-api .env when missing (local MiniLM / recommend)
	@ENV_FILE="$(BACKEND_DIR)/.env"; \
	if [ ! -d "$(BACKEND_DIR)" ]; then \
		printf '$(YELLOW)Backend not found at $(BACKEND_DIR).$(RESET)\n' >&2; exit 1; \
	fi; \
	if [ ! -f "$$ENV_FILE" ]; then \
		printf '$(YELLOW)No pad .env at $$ENV_FILE — copy from .env.example first.$(RESET)\n' >&2; exit 1; \
	fi; \
	if ! grep -q '^LINEAR_ML_PAD_BASE_URL=' "$$ENV_FILE"; then \
		printf '\n# Added by make _ensure-pad-ml-env (similar-items + recommend)\nLINEAR_ML_PAD_BASE_URL=http://localhost:%s\n' "$(PAD_ML_PORT)" >> "$$ENV_FILE"; \
		printf '$(GREEN)Appended LINEAR_ML_PAD_BASE_URL=http://localhost:$(PAD_ML_PORT) to pad .env$(RESET)\n'; \
	fi; \
	if ! grep -q '^LINEAR_ML_PAD_API_KEY=' "$$ENV_FILE"; then \
		KEY=$$(grep -E '^(LINEAR_ML_API_KEY|LINEAR_ML_API__API_KEY)=' "$(PAD_ML_ROOT)/.env" 2>/dev/null | head -1 | cut -d= -f2-); \
		if [ -n "$$KEY" ]; then \
			printf 'LINEAR_ML_PAD_API_KEY=%s\n' "$$KEY" >> "$$ENV_FILE"; \
			printf '$(GREEN)Appended LINEAR_ML_PAD_API_KEY from ml .env$(RESET)\n'; \
		fi; \
	fi

pad-ml-dev: _require-uv _ensure-pad-ml-env ## Pad Python helpers on :8092
	@test -d $(PAD_ML_ROOT) || { \
		printf '$(YELLOW)Pad ML not found at $(PAD_ML_ROOT).$(RESET) Expected ml/ directory inside linear-bits.\n' >&2; \
		exit 1; \
	}
	@$(MAKE) --no-print-directory _free-port PORT=$(PAD_ML_PORT) NAME="Pad ML"
	@printf '$(BOLD)Pad ML$(RESET) → http://localhost:$(PAD_ML_PORT)  $(DIM)($(PAD_ML_ROOT))$(RESET)\n'
	@printf '$(DIM)Restart pad-api after first _ensure-pad-ml-env so the Pad Python client picks up the URL.$(RESET)\n'
	cd $(PAD_ML_ROOT) && $(UV) sync --frozen --inexact --package linearml-pad && \
		set -a; if [ -f .env ]; then . ./.env; fi; set +a; \
		exec env LINEAR_ML_ENVIRONMENT=development \
		$(UV) run --no-sync --package linearml-pad linear-ml-pad serve --host 127.0.0.1 --port $(PAD_ML_PORT)

dev-stack: _require-node _require-go _require-deps hocuspocus-service-install _free-dev-ports ## Hub + Pad API, collab relay inside the API
	@printf '\n$(BOLD)Starting platform stack$(RESET)\n'
	@printf '  $(GREEN)Learning hub$(RESET)  http://localhost:$(LEARNING_HUB_PORT)\n'
	@printf '  $(GREEN)Backend$(RESET)     http://localhost:$(BACKEND_PORT)  $(DIM)(collab ws://localhost:$(BACKEND_PORT)/collab)$(RESET)\n'
	@printf '  $(DIM)Code runner: .local/piston-linode/state.env → Vite /__runner proxy$(RESET)\n'
	@printf '  $(DIM)Press Ctrl+C to stop both services.$(RESET)\n\n'
	@trap 'printf "\n$(YELLOW)Stopping…$(RESET)\n"; $(MAKE) --no-print-directory backend-stop; kill 0 2>/dev/null || true' INT TERM; \
	COLLAB_RELAY_EMBEDDED=true HOCUSPOCUS_ALLOW_INSECURE=true $(MAKE) --no-print-directory backend-dev & api_pid=$$!; \
	VITE_HOCUSPOCUS_URL=ws://localhost:$(BACKEND_PORT)/collab \
	$(NPM) run dev & vite_pid=$$!; \
	wait $$api_pid || exit $$?; \
	wait $$vite_pid

hocuspocus-dev: _require-node _require-deps ## Dev Hocuspocus relay on :1234 (no Postgres; web npm script)
	@$(MAKE) --no-print-directory _free-port PORT=$(HOCUSPOCUS_PORT) NAME=Hocuspocus
	@printf '$(BOLD)Hocuspocus$(RESET) → ws://localhost:$(HOCUSPOCUS_PORT)\n'
	HOCUSPOCUS_PORT=$(HOCUSPOCUS_PORT) HOCUSPOCUS_BIND=127.0.0.1 HOCUSPOCUS_ALLOW_INSECURE=true $(NPM) run hocuspocus

hocuspocus-service-install: _require-node ## Install deps for linear-services/hocuspocus
	@test -f $(HOCUSPOCUS_SERVICE_DIR)/node_modules/.package-lock.json && \
	test ! $(HOCUSPOCUS_SERVICE_DIR)/package-lock.json -nt $(HOCUSPOCUS_SERVICE_DIR)/node_modules/.package-lock.json || \
	npm ci --prefix $(HOCUSPOCUS_SERVICE_DIR)

hocuspocus-service-dev: _require-node hocuspocus-service-install ## Production Hocuspocus from linear-services/hocuspocus (:1234; optional DATABASE_URL)
	@$(MAKE) --no-print-directory _free-port PORT=$(HOCUSPOCUS_PORT) NAME=Hocuspocus
	@printf '$(BOLD)Hocuspocus service$(RESET) → ws://localhost:$(HOCUSPOCUS_PORT)\n'
	HOCUSPOCUS_PORT=$(HOCUSPOCUS_PORT) \
	HOCUSPOCUS_BIND=127.0.0.1 \
	HOCUSPOCUS_ALLOWED_ORIGINS=http://localhost:$(LEARNING_HUB_PORT),http://127.0.0.1:$(LEARNING_HUB_PORT) \
	npm run dev --prefix $(HOCUSPOCUS_SERVICE_DIR)

learning-hub-dev: _require-node _require-deps ## Learning hub Vite dev server on :4321 (LAN URL in terminal)
	@$(MAKE) --no-print-directory _free-port PORT=$(LEARNING_HUB_PORT) NAME=Learning\ hub
	@printf '$(BOLD)Learning hub$(RESET) → http://localhost:$(LEARNING_HUB_PORT)\n'
	$(NPM) run dev

frontend-dev: learning-hub-dev ## Alias — learning hub dev server

frontend: learning-hub-dev ## Alias — learning hub dev server

dev: learning-hub-dev ## Alias — learning hub dev server

resume-parser-install: _require-uv ## Install the Python résumé parser
	cd $(RESUME_PARSER_BACKEND_DIR) && $(UV) sync --inexact --package linearml-resume

resume-parser-dev: _require-uv resume-parser-install ## Résumé parser NLP API on :8091 (UI: /jobs/resume-parser on Learn :4321)
	@$(MAKE) --no-print-directory _free-port PORT=$(RESUME_PARSER_API_PORT) NAME="Resume Parser API"
	@printf '$(BOLD)Résumé parser UI$(RESET) → http://localhost:$(LEARNING_HUB_PORT)/jobs/resume-parser\n'
	@printf '$(BOLD)Python NLP API$(RESET)   → http://localhost:$(RESUME_PARSER_API_PORT)\n'
	@$(MAKE) --no-print-directory _resume-parser-backend-run RESUME_PARSER_ALLOWED_ORIGINS=http://localhost:$(LEARNING_HUB_PORT),http://127.0.0.1:$(LEARNING_HUB_PORT)

resume-parser-backend-dev: resume-parser-install ## Linear Resume Parser Python NLP API on :8091
	@$(MAKE) --no-print-directory _resume-parser-backend-run

_resume-parser-backend-run: _require-uv
	cd $(RESUME_PARSER_BACKEND_DIR) && exec env PORT=$(RESUME_PARSER_API_PORT) $(if $(RESUME_PARSER_ALLOWED_ORIGINS),RESUME_PARSER_ALLOWED_ORIGINS=$(RESUME_PARSER_ALLOWED_ORIGINS)) ../../.venv/bin/uvicorn linearml_resume.main:app --host 127.0.0.1 --port $(RESUME_PARSER_API_PORT)

backend: backend-dev ## Start the Pad API on :8070 and keep it running

backend-dev: _require-go backend-native ## Pad API on :8070; restarts if it exits (make backend-stop to end it)
	@test -d $(BACKEND_DIR) || { \
		printf '$(YELLOW)Backend not found at $(BACKEND_DIR).$(RESET)\n' >&2; \
		exit 1; \
	}
	@./scripts/qa/pad-api-supervise.sh start

backend-stop: ## Stop the supervised Pad API (:8070)
	@./scripts/qa/pad-api-supervise.sh stop

backend-restart: backend-stop backend-dev ## Restart the supervised Pad API

seed-owner-erp: _require-go ## Ingest private LINEARBITS owner ERP companies (NOOR-SHOP, TOTSY-JOY) into local Postgres
	@./scripts/seed-owner-erp.sh

jobs-db-up: _require-docker ## Start the Jobs Postgres via Docker (detached, :5435 — own DB, separate from pad's :5432)
	@test -d $(JOBS_BACKEND_DIR) || { \
		printf '$(YELLOW)Jobs backend not found at $(JOBS_BACKEND_DIR).$(RESET)\n' >&2; \
		exit 1; \
	}
	@printf '$(BOLD)Jobs Postgres$(RESET) → localhost:5435 (linearbits_jobs)\n'
	cd $(JOBS_BACKEND_DIR) && $(DOCKER_COMPOSE) up -d postgres

jobs-db-down: _require-docker ## Stop the Jobs Postgres Docker container
	cd $(JOBS_BACKEND_DIR) && $(DOCKER_COMPOSE) down

##@ Internal services (linear-services/)

# Local Docker Piston is optional — Learn Vite proxies to Linode via CODE_RUNNER_URL.
piston-up: _require-docker ## Start local Piston Docker (detached, :2000) — usually unnecessary
	@printf '$(BOLD)Piston$(RESET) → http://localhost:$(PISTON_PORT)/api/v2\n'
	@printf '$(DIM)Prefer CODE_RUNNER_URL → Linode (make piston-linode-deploy).$(RESET)\n'
	PISTON_PORT=$(PISTON_PORT) $(DOCKER_COMPOSE) up -d piston

piston-down: _require-docker ## Stop local Piston Docker container
	PISTON_PORT=$(PISTON_PORT) $(DOCKER_COMPOSE) stop piston

##@ Workspace process-compose (all sibling apps)

# brew install f1bonacc1/tap/process-compose
# Default enabled: learn :4321, pad-api :8070 (collab at /collab), ml-resume :8091, ml-pad :8092
# Selective start examples (or use the TUI):
#   process-compose -f process-compose.workspace.yaml -p 19090 -U --disable-dotenv up ml-gateway ml-pad
#   process-compose -f process-compose.workspace.yaml -p 19090 -U --disable-dotenv up ml-resume ml-voice
workspace-tui: _require-process-compose ## Interactive TUI for all workspace apps (learn/pad-api/ML/tools)
	@mkdir -p .local/logs .local/run
	@printf '$(BOLD)Workspace process-compose$(RESET)  $(DIM)core: learn :$(LEARNING_HUB_PORT) · pad-api :$(BACKEND_PORT) (collab /collab)$(RESET)\n'
	@printf '$(DIM)Disabled apps appear in the TUI — start/stop/restart as needed. Ctrl+C leaves detached stack running if started with workspace-up.$(RESET)\n\n'
	@if [ -S "$(PROCESS_COMPOSE_SOCKET)" ]; then \
		$(PROCESS_COMPOSE) $(PROCESS_COMPOSE_CLIENT_FLAGS) attach; \
	else \
		$(PROCESS_COMPOSE) $(PROCESS_COMPOSE_FLAGS) up; \
	fi

workspace-up: _require-process-compose ## Start workspace process-compose detached (core trio)
	@mkdir -p .local/logs .local/run
	@printf '$(BOLD)Workspace up$(RESET) (detached) → learn :$(LEARNING_HUB_PORT), pad-api :$(BACKEND_PORT) (collab /collab)\n'
	@printf '$(DIM)Attach TUI: $(CYAN)make workspace-tui$(RESET)$(DIM) · Stop: $(CYAN)make workspace-down$(RESET)\n'
	$(PROCESS_COMPOSE) $(PROCESS_COMPOSE_FLAGS) up -D

workspace-down: _require-process-compose ## Stop workspace process-compose stack
	@printf '$(BOLD)Workspace down$(RESET)\n'
	$(PROCESS_COMPOSE) $(PROCESS_COMPOSE_CLIENT_FLAGS) down

##@ Multi-repo workspace control plane (managed from linear-bits)

workspace-list: _require-node ## List all workspace repositories managed from linear-bits and their checkout status
	$(NPM_ROOT) run workspace:list

workspace-sync: _require-shipping-node ## Sync workspace packages, regenerate derived artifacts, and check external siblings
	$(NPM_ROOT) run workspace:sync

workspace-check-sync: _require-node ## Fail when any sibling tarball, consumer pin, or SDK mirror has drifted from linear-bits
	$(NPM_ROOT) run workspace:check-sync

workspace-verify: _require-shipping-node ## Verify all workspace repositories (typecheck, tests, audits) and tarball/SDK sync parity
	$(NPM_ROOT) run workspace:verify

preview: build ## Serve the production frontend build locally
	$(NPM) run preview

##@ Build & test

build: _require-shipping-node _require-deps ## Typecheck and build the main frontend for production
	$(NPM) run build

build-all: _require-shipping-node _require-deps ## Build Learn (the frontend in this repository)
	$(NPM_ROOT) run build:all

typecheck: _require-node _require-deps ## Run TypeScript on the main frontend (no emit)
	$(NPM) run typecheck

typecheck-all: _require-shipping-node _require-deps ## Typecheck Learn, shared, realtime, and shipped animation packages
	$(NPM_ROOT) run typecheck:all

test: _require-node _require-deps ## Main frontend unit tests (Vitest + orphan check)
	$(NPM) test

test-all: _require-shipping-node _require-go _require-uv _require-deps ## Learn, shared, realtime, animation, edge-worker, and resume NLP test suites
	$(NPM) test
	$(NPM_ROOT) run test:shared
	$(NPM_ROOT) run test:realtime
	$(NPM_ROOT) run test:animations
	$(NPM_ROOT) run test:edge-workers
	$(MAKE) --no-print-directory resume-parser-check

resume-parser-check: _require-uv resume-parser-install resume-ml-check ## Resume parser NLP gate (the UI is covered by Jobs tests under ../linear-job/web/apps/jobs/shell/resume-parser)

resume-ml-check: _require-uv resume-parser-install ## Lock, format, lint, and test the in-repo resume NLP service (ml/services/resume)
	cd $(RESUME_PARSER_BACKEND_DIR) && $(UV) lock --check
	cd $(RESUME_PARSER_HUB_DIR) && $(UV) sync --frozen --inexact --group dev
	cd $(RESUME_PARSER_BACKEND_DIR) && $(UV) run --no-sync --package linearml-resume ruff format --check src tests
	cd $(RESUME_PARSER_BACKEND_DIR) && $(UV) run --no-sync --package linearml-resume ruff check src tests
	cd $(RESUME_PARSER_BACKEND_DIR) && $(UV) run --no-sync --package linearml-resume python -m pytest -m 'not spark'

smoke-split: _require-node ## HTTP smoke checks for Learn :4321 incl. /games, /company, /jobs/resume-parser (+ NLP API :8091 when up)
	node scripts/qa/smoke-split-apps.mjs

test-edge-workers: _require-node ## Cloudflare Worker contract tests (linear-services/workers/*)
	$(NPM_ROOT) run test:edge-workers

# The relay owns every canvas document, and until 2026-09-12 not one of its test
# files ran in CI: root `npm ci` does not install linear-services/hocuspocus, so
# the lane needs hocuspocus-service-install first. Two of its tests had already
# rotted to `cancelled` in that blind spot, which is why the output goes through
# testLaneAudit.mjs rather than being trusted to the exit code — node --test
# exits 0 on a cancelled test.
test-services: _require-node hocuspocus-service-install ## Hocuspocus and db-backup tests (linear-services)
	@mkdir -p .tmp
	NO_COLOR=1 npm test --prefix $(HOCUSPOCUS_SERVICE_DIR) 2>&1 | tee .tmp/test-lane-hocuspocus.log
	node scripts/qa/testLaneAudit.mjs node .tmp/test-lane-hocuspocus.log 'Hocuspocus service tests'
	NO_COLOR=1 node --test linear-services/db-backup/backup.test.mjs 2>&1 | tee .tmp/test-lane-db-backup.log
	node scripts/qa/testLaneAudit.mjs node .tmp/test-lane-db-backup.log 'db-backup service tests'

check-content: _require-node ## Content/quiz/prep simulator quality checks
	$(NPM) run check:content

check-design: _require-node ## Design-system typography/token/a11y checks
	$(NPM) run check:design

check-generated: _require-node _require-go ## Generated artifact drift checks
	$(NPM) run check:generated

check-runner-compat-attestation: _require-node ## Verify exact-runtime evidence still covers hashed runner inputs; use --explain to see must vs skip
	$(NPM) run check:runner-compat-attestation
	git ls-files --error-unmatch web/server/judge/generated/runner-compatibility-attestation.json >/dev/null
	git diff --exit-code -- web/server/judge/generated/runner-compatibility-attestation.json

.PHONY: arch
arch: _require-go _require-node _require-uv ## Check Go, ML, and web architecture
	GOWORK=off $(GO) -C $(BACKEND_DIR) test ./internal/archtest -count=1
	$(MAKE) --no-print-directory -C ml arch
	$(MAKE) --no-print-directory check-architecture

check-architecture: _require-node ## Module-boundary and circular-dependency checks
	$(NPM) run check:boundaries
	$(NPM) run check:circular

docs-check: _require-node ## Verify canonical documentation, local links and retired hostnames
	$(NPM_ROOT) run check:docs
	$(NPM_ROOT) run check:retired-hosts

launch-state: _require-node ## [maintainers] Run launch probes via optional private overlay (LINEARBITS_PRIVATE_ROOT)
	$(NPM_ROOT) run check:launch-state
	$(NPM_ROOT) run test:check-docs

# The gates, their order and their commands live in scripts/gates/manifest.mjs.
# `make check GATE_ARGS=--list` prints them; --from and --only narrow a rerun.
check-fast: _require-node _require-deps ## Fast parallel pre-PR gates (docs, db, SDK, shared, realtime, edge, typecheck)
	node scripts/gates/run.mjs --tier fast --jobs 4 $(GATE_ARGS)

check: _require-shipping-node _require-go _require-uv _require-deps ## Full local release gate across Learn, embedded suites, packages, and backend
	node scripts/gates/run.mjs --tier release $(GATE_ARGS)

test-gates: _require-node ## Unit tests for the gate runner and manifest (scripts/gates)
	node --test scripts/gates/run.test.mjs

ZEN_SENTINEL := $(BACKEND_DIR)/bin/zen-go/.prepared.json
ERP_ZEN_SENTINEL := $(if $(ERP_BACKEND_PRESENT),$(ERP_BACKEND_DIR)/bin/zen-go/.prepared.json,)

$(BACKEND_DIR)/bin/zen-go/.prepared.json: $(BACKEND_DIR)/go.mod $(BACKEND_DIR)/scripts/prepare-zen-native.py
	@python3 $(BACKEND_DIR)/scripts/prepare-zen-native.py

$(ERP_BACKEND_DIR)/bin/zen-go/.prepared.json: $(ERP_BACKEND_DIR)/go.mod $(BACKEND_DIR)/scripts/prepare-zen-native.py
	@python3 $(BACKEND_DIR)/scripts/prepare-zen-native.py $(ERP_BACKEND_DIR)

backend-native: _require-go $(ZEN_SENTINEL) $(ERP_ZEN_SENTINEL)

backend-build: _require-go backend-native ## Compile unified server & migrate binaries → backend/bin/
	@set -e; \
	cd $(BACKEND_DIR); \
	GOWORK=off $(GO) build -tags "$(ERP_BUILD_TAG) ext_study_journal $(JOBS_BUILD_TAG)" -o bin/server ./cmd/server & p1=$$!; \
	GOWORK=off $(GO) build -tags "$(ERP_BUILD_TAG) ext_study_journal $(JOBS_BUILD_TAG)" -o bin/migrate ./cmd/migrate & p2=$$!; \
	rc=0; wait $$p1 || rc=$$?; wait $$p2 || rc=$$?; exit $$rc

backend-vet: _require-go backend-native ## Run go vet on all backend modules in parallel
	@set -e; logdir=$$(mktemp -d); trap 'rm -rf -- "$$logdir"' EXIT; \
	cd $(BACKEND_DIR); pids=(); labels=(); idx=0; \
	for m in $(BACKEND_MODULES); do \
		log="$$logdir/$$idx.log"; labels+=("$$m"); idx=$$((idx+1)); \
		(cd "$$m" && GOWORK=off $(GO) vet -tags "$(ERP_BUILD_TAG) ext_study_journal $(JOBS_BUILD_TAG)" ./...) >"$$log" 2>&1 & \
		pids+=($$!); \
	done; \
	rc=0; for i in "$${!pids[@]}"; do \
		if ! wait "$${pids[$$i]}"; then rc=1; echo "--- vet FAILED: $${labels[$$i]} ---" >&2; cat "$$logdir/$$i.log" >&2; \
		elif [ -s "$$logdir/$$i.log" ]; then cat "$$logdir/$$i.log"; fi; \
	done; exit $$rc

backend-lint: _require-go backend-native ## Run golangci-lint on all backend modules (sequential; golangci-lint uses a global lock)
	@if ! command -v golangci-lint >/dev/null 2>&1; then \
		printf '$(YELLOW)golangci-lint not installed; run go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0$(RESET)\n' >&2; \
		exit 1; \
	fi
	@set -e; cd $(BACKEND_DIR); rc=0; \
	for m in $(BACKEND_MODULES); do \
		cfg=".golangci.yml"; \
		if [ ! -f "$$m/$$cfg" ]; then cfg="$(CURDIR)/$(BACKEND_DIR)/.golangci.yml"; fi; \
		tags=""; \
		if [ "$$m" = "." ]; then tags="--build-tags=$(ERP_BUILD_TAG),ext_study_journal,$(JOBS_BUILD_TAG)"; fi; \
		echo "=== lint: $$m ==="; \
		if ! (cd "$$m" && GOWORK=off golangci-lint run --config "$$cfg" $$tags ./...); then \
			rc=1; echo "--- lint FAILED: $$m ---" >&2; \
		fi; \
	done; exit $$rc

BACKEND_TEST_EXCLUDE ?=

backend-test: _require-node _require-go backend-native ## Run Go tests on all backend modules in parallel with explicit skip auditing
	@set -e; logdir=$$(mktemp -d); trap 'rm -rf -- "$$logdir"' EXIT; \
	cd $(BACKEND_DIR); pids=(); labels=(); idx=0; \
	for m in $(BACKEND_MODULES); do \
		extra=""; \
		if [ -n "$(BACKEND_TEST_EXCLUDE)" ] && { [ "$$m" = "../../linear-erp/backend" ] || [ "$$m" = "../../linear-job/backend" ]; }; then \
			extra="--exclude-pkg=$(BACKEND_TEST_EXCLUDE)"; \
		fi; \
		log="$$logdir/$$idx.log"; labels+=("$$m"); idx=$$((idx+1)); \
		(cd "$$m" && GOWORK=off node "$(CURDIR)/scripts/qa/go-test-audit.mjs" --mode=hermetic --label="$$m" $$extra -- -tags "$(ERP_BUILD_TAG) ext_study_journal $(JOBS_BUILD_TAG)") >"$$log" 2>&1 & \
		pids+=($$!); \
	done; \
	rc=0; for i in "$${!pids[@]}"; do \
		if ! wait "$${pids[$$i]}"; then rc=1; fi; \
		cat "$$logdir/$$i.log"; \
	done; exit $$rc

backend-check: backend-native ## Vet, test, build, and run sqlc-diff + ERP/Jobs arch checks without duplicating arch packages
	@set -e; \
	$(MAKE) --no-print-directory backend-sqlc-diff; \
	$(MAKE) --no-print-directory backend-vet; \
	$(MAKE) --no-print-directory backend-build; \
	$(MAKE) --no-print-directory backend-test BACKEND_TEST_EXCLUDE="/internal/quality,/internal/suites,/internal/platform/pluginkit,/internal/platform/plugincaps,/internal/modules/allimports,/internal/archtest"; \
	if [ -n "$(ERP_BACKEND_PRESENT)" ]; then $(MAKE) --no-print-directory erp-arch; fi; \
	if [ -n "$(JOBS_BACKEND_PRESENT)" ]; then $(MAKE) --no-print-directory jobs-arch; fi

erp-vet: _require-go backend-native ## Run go vet on the sibling ERP packages
	GOWORK=off $(GO) -C $(BACKEND_DIR) vet $(ERP_GO_PACKAGE)/...

erp-test: _require-go backend-native ## Run hermetic Go unit tests for the embedded ERP runtime and its migrate CLI
	GOWORK=off $(GO) -C $(BACKEND_DIR) test $(ERP_GO_PACKAGE)/cmd/migrate/... $(ERP_GO_PACKAGE)/internal/testutil/schemasql/... $(ERP_GO_PACKAGE)/internal/platform/config/... $(ERP_GO_PACKAGE)/internal/platform/observability/... $(ERP_GO_PACKAGE)/internal/platform/http/... -count=1

# Static architecture gates for the embedded ERP runtime, including
# seed-page/route parity against the sibling ERP shared package.
erp-arch: _require-go _require-node backend-native ## Run the embedded ERP's static architecture tests (Go + web seams, suite boundaries, table ownership, plugin capabilities, import coverage)
	ERP_ROOT= GOWORK=off $(GO) -C $(BACKEND_DIR) test $(ERP_GO_PACKAGE)/internal/quality/... $(ERP_GO_PACKAGE)/internal/suites/... $(ERP_GO_PACKAGE)/internal/platform/pluginkit/... $(ERP_GO_PACKAGE)/internal/platform/plugincaps/... $(ERP_GO_PACKAGE)/internal/modules/allimports/... -count=1
	node $(ERP_BACKEND_DIR)/../scripts/check-arch.mjs

jobs-vet: _require-go ## Run go vet on the sibling Jobs packages
	GOWORK=off $(GO) -C $(JOBS_BACKEND_DIR) vet ./...

jobs-test: _require-go ## Run hermetic Go unit tests for the sibling Jobs runtime
	GOWORK=off $(GO) -C $(JOBS_BACKEND_DIR) test -short ./... -count=1

jobs-arch: _require-go _require-node ## Run the sibling Jobs Go, sqlc-unused, and web static architecture checks
	GOWORK=off $(GO) -C $(JOBS_BACKEND_DIR) test ./internal/archtest -count=1
	node $(JOBS_BACKEND_DIR)/../scripts/check-sqlc-unused.mjs
	node $(JOBS_BACKEND_DIR)/../scripts/check-arch.mjs

erp-build-tools: _require-go backend-native ## Compile embedded ERP companion CLIs → backend/bin/
	@mkdir -p $(BACKEND_DIR)/bin
	GOWORK=off $(GO) -C $(BACKEND_DIR) build -o bin/erp-migrate $(ERP_GO_PACKAGE)/cmd/migrate
	GOWORK=off $(GO) -C $(BACKEND_DIR) build -o bin/erp-seed $(ERP_GO_PACKAGE)/cmd/seed
	GOWORK=off $(GO) -C $(BACKEND_DIR) build -o bin/erp-create-admin $(ERP_GO_PACKAGE)/cmd/create-admin
	GOWORK=off $(GO) -C $(BACKEND_DIR) build -o bin/erp-script-runner $(ERP_GO_PACKAGE)/cmd/script-runner
	GOWORK=off $(GO) -C $(BACKEND_DIR) build -o bin/erp-outbox-dlq $(ERP_GO_PACKAGE)/cmd/outbox-dlq
	GOWORK=off $(GO) -C $(BACKEND_DIR) build -o bin/erp-rekey-secrets $(ERP_GO_PACKAGE)/cmd/rekey-secrets

pad-api-check: _require-go _require-node backend-native ## Format, vet, build, and test the Pad API on disposable Postgres 18
	./scripts/qa/pad-api-check.sh

backend-sqlc-diff: _require-go backend-native ## Fail when committed sqlc output differs from backend/db/queries
	python3 scripts/db/check-backend-sqlc.py

backend-sqlc-generate: _require-go backend-native ## Regenerate sqlc output in backend/internal/platform/database/postgres from backend/db/queries
	python3 scripts/db/check-backend-sqlc.py generate

backend-integration-check: _require-node _require-go ## Run backend-check-integration on its own disposable Postgres 18 after migrations and seeds (what CI runs)
	./scripts/qa/backend-integration-check.sh

BACKEND_INTEGRATION_PKGS ?=
backend-check-integration: _require-node _require-go db-check backend-native ## Run database, tagged Yjs, route, and race checks on TEST_DATABASE_URL
	@node scripts/db/assert-disposable-test-database.mjs
	@cd $(BACKEND_DIR) && DATABASE_URL="$$TEST_DATABASE_URL" RUN_MIGRATIONS=true \
		NATIVE_AUTH_TEST_DATABASE_URL="$${NATIVE_AUTH_TEST_DATABASE_URL:-$$TEST_DATABASE_URL}" \
		node "$(CURDIR)/scripts/qa/go-test-audit.mjs" --mode=integration --label=integration \
		$(if $(BACKEND_INTEGRATION_PKGS),--include-pkgs="$(BACKEND_INTEGRATION_PKGS)",) -- \
		-count=1 -p=1 -race $(BACKEND_INTEGRATION_FAILFAST) -tags=integration,$(ERP_BUILD_TAG),$(JOBS_BUILD_TAG),ext_study_journal $(if $(BACKEND_INTEGRATION_SKIP),'-skip=$(BACKEND_INTEGRATION_SKIP)',)

learn-doctor: _require-node ## Report local Learn API, ML, collab, assets, and runner readiness
	node scripts/qa/learn-doctor.mjs

learn-functional-audit: _require-node ## Run Learn against isolated PostgreSQL 18 and local test services
	bash scripts/qa/learn-functional-audit.sh

learn-local-qa: _require-node ## QA test accounts, certifications, and admin against make start (not isolated)
	bash scripts/qa/learn-local-qa.sh

##@ Database

db-check: _require-node ## Verify backend/db/ migrations numbering/naming and required seed files
	./scripts/check-migrations.sh
	$(NPM_ROOT) run test:migration-numbering

db-migrate: ## Apply the migrations (Pad, Jobs, ERP) and seeds to DATABASE_URL (see docs/DATABASE.md)
	./scripts/migrate-db.sh

db-schema-audit: ## Fail on schema hygiene gaps (keys, FK indexes, RLS, duplicate indexes) in the DATABASE_URL database
	./scripts/db/db-schema-audit.sh

db-resync-checksums: ## Local dev: refresh schema_migrations checksums after editing applied SQL
	./scripts/db/resync-migration-checksums.sh

content-seed: _require-node ## Regenerate backend/db/seeds/content_seed.sql and apply to DATABASE_URL
	$(NPM) run export-content-sql
	SEED_CONTENT=1 ./scripts/migrate-db.sh

jobtrace-seed: ## Migrate and synchronize curated Linear Pad companies to DATABASE_URL
	./scripts/migrate-db.sh

##@ Deploy (Maintainers Only — requires LINEARBITS_PRIVATE_ROOT / private overlay)

ship: ## [maintainers] Deploy unified linearbits-app to Railway production (requires private overlay)
	node scripts/lib/run-private.mjs ship app --env production

ship-prod: ship ## Compatibility alias for `make ship`

RELEASE_TARGET ?= app

build-release-image: ## [maintainers] Build the hosted release artifact for HEAD (RELEASE_TARGET=app|ml|both)
	node scripts/lib/run-private.mjs build-release-image --target "$(RELEASE_TARGET)"

ship-image: ## [maintainers] Deploy the CI-built app image for HEAD by digest (requires private overlay)
	LINEARBITS_PREBUILT_MANIFEST_ONLY="$${LINEARBITS_PREBUILT_MANIFEST_ONLY:-1}" node scripts/lib/run-private.mjs ship app --env production --registry-image "ghcr.io/linearbits/linear-bits:$$(git rev-parse HEAD)" --prebuilt $(SHIP_ARGS)

ship-ml-image: ## [maintainers] Deploy the CI-built ML image for HEAD by digest (requires private overlay)
	node scripts/lib/run-private.mjs ship ml --env production --registry-image "ghcr.io/linearbits/linear-bits:ml-$$(git rev-parse HEAD)" --prebuilt $(SHIP_ARGS)

ship-ml: ## [maintainers] Deploy unified linearbits-ml gateway to Railway production (requires private overlay)
	node scripts/lib/run-private.mjs ship ml --env production

ship-worker: ## [maintainers] Deploy optional ai-apply-worker to Railway production (requires private overlay)
	node scripts/lib/run-private.mjs ship worker --env production

app-stage-check: ## [maintainers] Verify unified app build context, aliases, and extracted dependencies (requires private overlay)
	node scripts/lib/run-private.mjs stage-app-check

railway-deploy: ## [maintainers] Deploy enabled Railway services in dependency order (requires private overlay)
	node scripts/lib/run-private.mjs ship --only app,ml,worker --archive --env production

piston-linode-deploy: ## Provision Linode VPS + privileged Piston + wire CODE_RUNNER_URL (needs LINODE_TOKEN)
	chmod +x linear-services/piston/scripts/linode-deploy.sh
	./linear-services/piston/scripts/linode-deploy.sh

piston-linode-destroy: ## Delete the Linode linear-pad-piston VPS (needs LINODE_TOKEN)
	chmod +x linear-services/piston/scripts/linode-deploy.sh
	./linear-services/piston/scripts/linode-deploy.sh --destroy

##@ Cleanup

clean: backend-clean ## Remove local web and backend build outputs, preserving shared caches
	cd "$(LEARNING_HUB_DIR)" && rm -rf dist node_modules/.vite \
	       tsconfig.tsbuildinfo tsconfig.node.tsbuildinfo vite.config.js vite.config.d.ts

backend-clean: ## Remove locally built backend binaries
	cd "$(BACKEND_DIR)" && rm -rf bin

_require-node:
	@command -v node >/dev/null 2>&1 || { \
		printf '$(YELLOW)Node.js is required.$(RESET) Install from https://nodejs.org/ then run $(CYAN)make install$(RESET).\n' >&2; \
		exit 1; \
	}

_require-shipping-node: _require-node
	@node web/scripts/gates/check-build-node.mjs

_require-go:
	@command -v go >/dev/null 2>&1 || { \
		printf '$(YELLOW)Go is required for backend targets.$(RESET) Install from https://go.dev/dl/\n' >&2; \
		exit 1; \
	}

_require-uv:
	@command -v uv >/dev/null 2>&1 || { \
		printf '$(YELLOW)uv is required for the resume parser backend.$(RESET) Install from https://docs.astral.sh/uv/\n' >&2; \
		exit 1; \
	}

_require-deps:
	@test -d node_modules || { \
		printf '$(YELLOW)Workspace dependencies missing.$(RESET) Run $(CYAN)make install$(RESET) first.\n' >&2; \
		exit 1; \
	}

_require-docker:
	@command -v docker >/dev/null 2>&1 || { \
		printf '$(YELLOW)Docker is required for internal service targets.$(RESET) Install Docker Desktop then retry.\n' >&2; \
		exit 1; \
	}
	@docker info >/dev/null 2>&1 || { \
		printf '$(YELLOW)Docker daemon is not running.$(RESET) Start Docker Desktop then retry.\n' >&2; \
		exit 1; \
	}

_require-process-compose:
	@command -v $(PROCESS_COMPOSE) >/dev/null 2>&1 || { \
		printf '$(YELLOW)process-compose is required.$(RESET) Install with $(CYAN)brew install f1bonacc1/tap/process-compose$(RESET) then retry.\n' >&2; \
		exit 1; \
	}

_free-dev-ports:
	@$(MAKE) --no-print-directory _free-port PORT=$(LEARNING_HUB_PORT) NAME=Learning\ hub
	@$(MAKE) --no-print-directory _free-port PORT=$(BACKEND_PORT) NAME=Backend
	@$(MAKE) --no-print-directory _free-port PORT=$(HOCUSPOCUS_PORT) NAME=Hocuspocus

_free-port:
	@if [ '$(PORT)' = '$(BACKEND_PORT)' ]; then ./scripts/qa/pad-api-supervise.sh stop; fi
	@port='$(PORT)'; \
	label='$(NAME)'; \
	pids=$$(lsof -ti tcp:$$port -sTCP:LISTEN 2>/dev/null | tr '\n' ' ' | sed 's/[[:space:]]*$$//'); \
	if [[ -z "$$pids" ]]; then exit 0; fi; \
	printf '$(YELLOW)%s :%s in use (PID %s) — stopping…$(RESET)\n' "$$label" "$$port" "$$pids"; \
	kill $$pids 2>/dev/null || true; \
	for _ in 1 2 3 4 5 6 7 8 9 10; do \
		sleep 0.2; \
		remaining=$$(lsof -ti tcp:$$port -sTCP:LISTEN 2>/dev/null | tr '\n' ' ' | sed 's/[[:space:]]*$$//'); \
		[[ -z "$$remaining" ]] && exit 0; \
	done; \
	printf '$(YELLOW)%s :%s still busy (PID %s) — force stopping…$(RESET)\n' "$$label" "$$port" "$$remaining"; \
	kill -9 $$remaining 2>/dev/null || true

.PHONY: help install community-dev source-export start dev-all dev-collab dev-stack dev-ml hocuspocus-dev hocuspocus-service-install hocuspocus-service-dev \
	        learning-hub-dev frontend frontend-dev dev \
	        resume-parser-install resume-parser-dev resume-parser-backend-dev resume-parser-check resume-ml-check \
	        backend backend-dev backend-stop backend-restart _ensure-pad-ml-env pad-ml-dev jobs-db-up jobs-db-down piston-up piston-down preview \
        build build-all typecheck typecheck-all test test-all smoke-split test-edge-workers test-services \
        check-content check-design check-generated check-architecture check-runner-compat-attestation docs-check launch-state check check-fast test-gates \
	        backend-build backend-vet backend-test backend-check backend-sqlc-diff backend-sqlc-generate backend-integration-check backend-check-integration erp-vet erp-test erp-arch erp-build-tools jobs-vet jobs-test jobs-arch learn-doctor learn-functional-audit learn-local-qa \
        db-check db-migrate db-schema-audit db-resync-checksums content-seed jobtrace-seed app-stage-check ship ship-prod build-release-image ship-image ship-ml-image ship-ml ship-worker railway-deploy piston-linode-deploy piston-linode-destroy \
        workspace-tui workspace-up workspace-down workspace-list workspace-sync workspace-check-sync workspace-verify \
        clean backend-clean \
	        _resume-parser-backend-run _require-node _require-shipping-node _require-go _require-uv _require-deps _require-docker \
	        _free-dev-ports _free-port

.PHONY: backend-native backend-lint

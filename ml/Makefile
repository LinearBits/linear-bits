# Developer entry points for the Python services.
.DEFAULT_GOAL := help
UV ?= uv

.PHONY: help
help: ## Show this help
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

# --------------------------------------------------------------- setup ------ #
.PHONY: sync
sync: ## Install core + all services (light base deps) + dev tools
	$(UV) sync --locked --all-packages

.PHONY: sync-pad sync-resume sync-news sync-voice
sync-pad: ## Install the Pad Python helpers
	$(UV) sync --package linearml-pad

sync-resume: ## Install the résumé parser
	$(UV) sync --package linearml-resume

sync-news: ## Install the deterministic News service
	$(UV) sync --package linearml-news

sync-voice: ## Install the Voice compatibility API
	$(UV) sync --package linearml-voice

.PHONY: workbench
workbench: ## Install the JupyterLab / plotting workbench extra
	$(UV) sync --package linearml-core --extra workbench

.PHONY: sync-native
sync-native: ## Install native MLOps CLIs (MLflow, Prefect, DVC) + monitoring/HPO libs
	$(UV) sync --all-packages --group native-mlops

# --------------------------------------------------------------- quality ---- #
.PHONY: fmt
fmt: ## Format + autofix
	$(UV) run ruff format .
	$(UV) run ruff check --fix .

.PHONY: lint
lint: ## Lint
	$(UV) run ruff check .

.PHONY: arch
arch: ## Run workspace architecture and hygiene gates
	$(UV) run --all-packages --group dev pytest packages/core/tests/test_architecture.py

.PHONY: precommit
precommit: ## Install + run the hub-wide pre-commit hooks (ruff + hygiene) on all files
	$(UV) run pre-commit install
	$(UV) run pre-commit run --all-files

.PHONY: test
test: ## Test the supported Python APIs and deterministic helpers in parallel across packages
	@if [ ! -f .venv/.sync-stamp ] || [ uv.lock -nt .venv/.sync-stamp ] || [ pyproject.toml -nt .venv/.sync-stamp ]; then \
		$(UV) sync --locked --all-packages && touch .venv/.sync-stamp; \
	fi
	@set -euo pipefail; logdir=$$(mktemp -d); trap 'rm -rf -- "$$logdir"' EXIT; \
	pids=(); names=(); \
	for suite in packages/core/tests services/*/tests; do \
		[ -d "$$suite" ] || continue; \
		name=$$(echo "$$suite" | tr '/' '_'); names+=("$$name"); \
		$(UV) run --no-sync pytest -q "$$suite" >"$$logdir/$$name.log" 2>&1 & \
		pids+=($$!); \
	done; \
	rc=0; for i in "$${!pids[@]}"; do \
		if ! wait "$${pids[$$i]}"; then rc=1; echo "--- FAILED: $${names[$$i]} ---" >&2; fi; \
		cat "$$logdir/$${names[$$i]}.log"; \
	done; exit $$rc

.PHONY: smoke-pad-live
smoke-pad-live: ## Exercise the live Go learning tests with disposable PostgreSQL and a local Pad gateway
	bash scripts/check-pad-live.sh

PYTHON_COMPONENTS := core gateway hub news pad resume voice

TYPECHECK_CACHE := .local/typecheck-cache

.PHONY: typecheck
typecheck: ## Typecheck the Python modules shipped in the wheels (cached venv + mypy cache)
	@set -euo pipefail; \
	mkdir -p "$(TYPECHECK_CACHE)"; \
	stamp=$$(shasum -a 256 uv.lock pyproject.toml packages/*/pyproject.toml services/*/pyproject.toml | shasum -a 256 | awk '{print $$1}'); \
	venv_dir="$(TYPECHECK_CACHE)/venv"; \
	mypy_cache="$(TYPECHECK_CACHE)/mypy-cache"; \
	if [ ! -f "$(TYPECHECK_CACHE)/stamp" ] || [ "$$(cat "$(TYPECHECK_CACHE)/stamp")" != "$$stamp" ]; then \
		UV_PROJECT_ENVIRONMENT="$$venv_dir" $(UV) sync --locked --all-packages --no-editable \
			$(foreach component,$(PYTHON_COMPONENTS),--reinstall-package linearml-$(component)) \
			--group dev >/dev/null; \
		printf '%s\n' "$$stamp" > "$(TYPECHECK_CACHE)/stamp"; \
	fi; \
	UV_PROJECT_ENVIRONMENT="$$venv_dir" $(UV) run --no-sync --with mypy mypy --config-file=pyproject.toml \
		--cache-dir "$$mypy_cache" --follow-untyped-imports \
		$(foreach component,$(PYTHON_COMPONENTS),-p linearml_$(component))

.PHONY: ci
ci: sync ## Check and test the Python services
	$(UV) run --no-sync ruff format --check .
	$(UV) run --no-sync ruff check .
	$(MAKE) arch
	$(MAKE) typecheck
	$(MAKE) test
	docker compose config --quiet

# --------------------------------------------------------------- run --------- #
.PHONY: pad-serve
pad-serve: ## Serve Pad Python helpers (:8092)
	$(UV) run linear-ml-pad serve

.PHONY: hub-serve
hub-serve: ## Serve the service directory and operator console (:8088)
	$(UV) run linear-ml-hub

.PHONY: news-serve
news-serve: ## Serve deterministic News features (:8094)
	$(UV) run linear-ml-news serve

.PHONY: resume-serve
resume-serve: ## Serve the resume intelligence API (:8091)
	$(UV) run --package linearml-resume uvicorn linearml_resume.main:app --host 0.0.0.0 --port 8091

.PHONY: voice-serve
voice-serve: ## Serve the Voice compatibility API (:8095)
	$(UV) run --package linearml-voice linear-ml-voice

.PHONY: voice-stub-serve
voice-stub-serve: ## Serve the deterministic Voice test fixture (:8095)
	@set -a; \
	if [ -f .env ]; then . ./.env; fi; \
	set +a; \
	VOICE_ML_STUB=1 $(UV) run --no-sync --package linearml-voice uvicorn linearml_voice.main:app \
		--host "$${VOICE_ML_HOST:-127.0.0.1}" --port "$${VOICE_ML_PORT:-8095}"

.PHONY: jupyter
jupyter: workbench ## Launch JupyterLab over notebooks/
	$(UV) run jupyter lab --notebook-dir notebooks

.PHONY: pad-modules
pad-modules: ## List available Pad Python helpers
	$(UV) run linear-ml-pad modules

# --------------------------------------------------------------- native ------ #
# Primary local path: host processes (uv). Prefer process-compose when installed
# (`brew install process-compose`); otherwise scripts/native/stack.sh manages PIDs.
.PHONY: native-prepare native-mlops native-hub native-serving native-workbench native-down native-status monitor-sample
native-prepare: ## Create .local/ runtime dirs for file-backed MLflow/Prefect/DVC
	@./scripts/native/prepare.sh

native-mlops: native-prepare ## native: MLflow (:5001) + Prefect (:4200)
	@if command -v process-compose >/dev/null 2>&1; then \
		process-compose up mlflow prefect -D; \
	else \
		./scripts/native/stack.sh up mlops; \
	fi

native-hub: native-prepare ## native: MLflow + Prefect + hub console (:8088)
	@if command -v process-compose >/dev/null 2>&1; then \
		process-compose up mlflow prefect hub -D; \
	else \
		./scripts/native/stack.sh up hub; \
	fi

native-serving: native-prepare ## native: Pad, résumé, News and Voice APIs
	@if command -v process-compose >/dev/null 2>&1; then \
		process-compose up pad resume news voice -D; \
	else \
		./scripts/native/stack.sh up serving; \
	fi

native-workbench: native-prepare ## native: hub stack + JupyterLab
	@if command -v process-compose >/dev/null 2>&1; then \
		process-compose up mlflow prefect hub jupyter -D; \
	else \
		./scripts/native/stack.sh up workbench; \
	fi

native-down: ## Stop native process-compose or PID-managed stack
	@if command -v process-compose >/dev/null 2>&1; then \
		process-compose down 2>/dev/null || true; \
	fi
	@./scripts/native/stack.sh down

native-status: ## Show native stack process status
	@./scripts/native/stack.sh status

monitor-sample: ## Write a sample Evidently/numeric drift report under .local/reports/
	@$(UV) run --package linearml-core --extra monitoring \
		python -m linearml_core.monitoring --sample --out .local/reports/sample-drift.html

# --------------------------------------------------------------- stack ------- #
# Optional Docker fallback (Postgres/MinIO/Label Studio when you need them).
.PHONY: up-hub up-serving up-mlops up-labeling up-workbench down
up-hub: ## docker: control plane + operator console
	docker compose --profile hub up -d

up-serving: ## docker: application model/parse APIs
	docker compose --profile serving up -d

up-mlops: ## docker: mlflow + minio + prefect + hub-postgres
	docker compose --profile mlops up -d

up-workbench: ## docker: control plane and JupyterLab
	docker compose --profile workbench up -d

down: ## docker: tear down the whole stack
	docker compose --profile hub --profile serving --profile mlops --profile workbench down

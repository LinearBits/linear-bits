#!/usr/bin/env node
// Scaffold a drop-in Go API extension module under backend/internal/domains/<group>/ext_<name>/
// with an automatic Service registration file in backend/internal/app/ext_<name>.go
// and an optional GDPR privacy plan in the module's own privacy_plan.go.
// Usage:
//   npm run new-backend-module -- <snake_or_kebab_name> [--privacy] [--entity] [--flag [--flag-dependencies <flag,...>]] [--category <label>] [--domain <group>] [--requires <module,...>] [--dry-run]
//
// --requires names the modules this one builds on: other extension modules or
// core modules from backend/internal/app/core_modules.go (billing, jobs, …).
// --flag-dependencies names core flags (dojo, jobs, …) the module's ext_* flag
// depends on, so the switch follows a core module that has no Go subsystem.
// --privacy also writes the migration that creates the module's table.
// --entity mounts ready-made CRUD routes (/api/ext/<name>/items) via shared/extkit.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const USAGE = 'Usage: npm run new-backend-module -- <module_name> [--privacy] [--entity] [--flag [--flag-dependencies <flag,...>]] [--category <label>] [--domain <group>] [--requires <module,...>] [--dry-run]';
let values;
let positionals;
try {
  ({ values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'dry-run': { type: 'boolean' },
      privacy: { type: 'boolean' },
      entity: { type: 'boolean' },
      flag: { type: 'boolean' },
      requires: { type: 'string' },
      category: { type: 'string' },
      'flag-dependencies': { type: 'string' },
      domain: { type: 'string' },
    },
  }));
} catch (error) {
  console.error(error.message);
  console.error(USAGE);
  process.exit(1);
}
const dryRun = values['dry-run'] ?? false;
const withPrivacy = values.privacy ?? false;
const withEntity = values.entity ?? false;
const withFlag = values.flag ?? false;
// internal/archtest only admits domain packages under these groups.
const DOMAIN_GROUPS = ['admin', 'career', 'collab', 'commerce', 'enterprise', 'identity', 'learning'];
const domain = (values.domain ?? 'enterprise').trim();
const requiresArg = values.requires ?? '';
const category = (values.category ?? 'General').trim();
const rawName = positionals[0] ?? '';
const baseSnake = rawName.trim().toLowerCase().replace(/-/g, '_').replace(/^ext_/, '');
const pkg = `ext_${baseSnake}`;
const routeSlug = baseSnake.replace(/_/g, '-');
const goKeywords = new Set([
  'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough',
  'for', 'func', 'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range',
  'return', 'select', 'struct', 'switch', 'type', 'var',
]);

if (positionals.length !== 1 || !/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(baseSnake) || goKeywords.has(pkg) || baseSnake === 'main') {
  console.error(USAGE);
  process.exit(1);
}
if (!DOMAIN_GROUPS.includes(domain)) {
  console.error(`--domain must be one of: ${DOMAIN_GROUPS.join(', ')}`);
  process.exit(1);
}
if (!category || category.length > 40 || category.startsWith('--') || /["\\\n]/.test(category)) {
  console.error('--category must be 1-40 characters without quotes or backslashes');
  process.exit(1);
}

const flagDependencies = (values['flag-dependencies'] ?? '').split(',').map((key) => key.trim()).filter(Boolean);
if (Object.hasOwn(values, 'flag-dependencies') && (!withFlag || !flagDependencies.length || flagDependencies.some((key) => !/^[a-z][a-z0-9_]*$/.test(key)))) {
  console.error('--flag-dependencies needs --flag and a comma-separated list of flag keys');
  process.exit(1);
}
const flagDependenciesLine = flagDependencies.length
  ? `\n\t\tDependencies:   []featureflags.Key{${flagDependencies.map((key) => `"${key}"`).join(', ')}},`
  : '';
const moduleName = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/;
const requires = requiresArg.split(',').map((name) => name.trim()).filter(Boolean);
if (Object.hasOwn(values, 'requires') && (requires.length === 0 || requiresArg.startsWith('--'))) {
  console.error('--requires needs a comma-separated list of module names');
  process.exit(1);
}
for (const [index, required] of requires.entries()) {
  if (!moduleName.test(required) || required === routeSlug) {
    console.error(`--requires "${required}" must be another module name`);
    process.exit(1);
  }
  if (requires.indexOf(required) !== index) {
    console.error(`--requires lists "${required}" more than once`);
    process.exit(1);
  }
}
const appDir = join(repoRoot, 'backend', 'internal', 'app');
const coreModules = new Set();
const knownModules = new Set();
if (existsSync(appDir)) {
  for (const file of readdirSync(appDir).filter((name) => name.endsWith('.go') && !name.endsWith('_test.go'))) {
    const source = readFileSync(join(appDir, file), 'utf8');
    const pattern = /\{name: "([a-z0-9_-]+)"|RegisterModuleFactory\("([a-z0-9_-]+)"|^\s+Name:\s+"([a-z0-9_-]+)",/gm;
    for (const match of source.matchAll(pattern)) {
      if (match[1]) coreModules.add(match[1]);
      knownModules.add(match[1] ?? match[2] ?? match[3]);
    }
  }
}
if (coreModules.has(routeSlug)) {
  console.error(`"${routeSlug}" is a core module name in backend/internal/app/core_modules.go; pick another`);
  process.exit(1);
}
for (const required of requires) {
  if (!knownModules.has(required))
    console.warn(`! --requires "${required}": no core module or registered extension module has that name yet. The API fails at startup until one does.`);
}
const requiresLine = requires.length
  ? `\n\t\tRequires: []string{${requires.map((name) => `"${name}"`).join(', ')}},`
  : '';

const pkgRel = `internal/domains/${domain}/${pkg}`;
const pkgDir = join(repoRoot, 'backend', ...pkgRel.split('/'));
const handlerPath = join(pkgDir, 'handler.go');
const testPath = join(pkgDir, 'handler_test.go');
const regPath = join(repoRoot, 'backend', 'internal', 'app', `${pkg}.go`);
const privacyPath = join(pkgDir, 'privacy_plan.go');
const pascal = baseSnake
  .split('_')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join('');

const privacyMethod = withPrivacy
  ? `
// PrivacyPlan satisfies app.PrivacyModule.
func (*Handler) PrivacyPlan() privacy.Plan {
	return PrivacyPlan()
}
`
  : '';

const privacyImport = withPrivacy ? '\t"github.com/LinearBits/linear-bits/internal/platform/privacy"\n' : '';

const flagDecl = withFlag
  ? `
const FeatureFlagKey = "${pkg}_enabled"

// FeatureGateFn checks whether a site feature flag is enabled.
type FeatureGateFn func(ctx context.Context, key string) bool
`
  : '';

const gateField = withFlag ? '\n\tgate FeatureGateFn' : '';
const gateParam = withFlag ? ', gate FeatureGateFn' : '';
const gateInit = withFlag ? ', gate: gate' : '';
const routeFlagCheck = withFlag
  ? `\tif h.gate != nil && !h.gate(r.Context(), FeatureFlagKey) {
\t\thttputil.WriteErr(w, http.StatusNotFound, "${routeSlug} extension is disabled")
\t\treturn
\t}
`
  : '';
const eventFlagCheck = withFlag
  ? `\tif h.gate != nil && !h.gate(ctx, FeatureFlagKey) {
\t\treturn
\t}
`
  : '';
const eventCtxName = withFlag ? 'ctx' : '_';
const entityImports = withEntity
  ? `
	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/extkit"
	"github.com/jackc/pgx/v5/pgxpool"`
  : '';
const entityField = withEntity ? '\n\tstore    extkit.ResourceStore[map[string]any]' : '';
const entityPoolParam = withEntity ? ', pool *pgxpool.Pool' : '';
const entityAuthAdapter = withEntity
  ? `
type viewerAuthAdapter struct{ auth SessionAuth }

func (a viewerAuthAdapter) ViewerFromRequest(ctx context.Context, r *http.Request) (extcontract.Viewer, int, string) {
	if a.auth == nil {
		return extcontract.Viewer{}, http.StatusServiceUnavailable, "authentication unavailable"
	}
	p, code, msg := a.auth.ProfileFromRequest(ctx, r)
	if code != 0 || p == nil {
		return extcontract.Viewer{}, code, msg
	}
	return extcontract.Viewer{ID: p.ID, IsAnonymous: p.IsAnonymous}, 0, ""
}
`
  : '';
const entityStoreInit = withEntity
  ? `
	var store extkit.ResourceStore[map[string]any] = extkit.NewMemoryDocumentStore()
	if pool != nil {
		store = extkit.NewPGKVStore(pool, "${routeSlug}", "${pascal}")
	}`
  : '';
const entityStructField = withEntity ? ', store: store' : '';
const entityKitFlag = withFlag ? 'FeatureFlagKey' : '""';
const entityKitGate = withFlag ? 'h.gate' : 'nil';
const entityRouteMount = withEntity
  ? `
	extkit.RegisterResourceRoutes(mux, extkit.HandlerKit{
		Module:  h.Name(),
		FlagKey: ${entityKitFlag},
		Auth:    viewerAuthAdapter{auth: h.auth},
		Gate:    ${entityKitGate},
	}, "/api/ext/${routeSlug}/items", h.store)`
  : '';

const handlerSource = `package ${pkg}

import (
	"context"
	"net/http"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
${privacyImport}	"github.com/LinearBits/linear-bits/shared/httputil"${entityImports}
)
${flagDecl}
// SessionAuth is the narrow viewer resolver required by this module.
type SessionAuth interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
}
${entityAuthAdapter}
// Handler implements the ${routeSlug} API module. Every route is served under
// /api/ext/${routeSlug}/ and is called from the frontend with
// host.fetch('/api/ext/${routeSlug}/...').
type Handler struct {
	auth SessionAuth${gateField}${entityField}

	mu       sync.Mutex
	verified map[string]int
}

// NewHandler constructs a ${routeSlug} Handler and subscribes to core events.
// A nil bus ignores the subscription, so tests can pass nil.
func NewHandler(auth SessionAuth, events *domainevents.Bus${entityPoolParam}${gateParam}) *Handler {${entityStoreInit}
	h := &Handler{auth: auth${entityStructField}${gateInit}, verified: map[string]int{}}
	domainevents.Subscribe(events, domainevents.ProblemVerified, h.Name(), h.onProblemVerified)
	return h
}

// Name satisfies app.Module.
func (*Handler) Name() string { return "${routeSlug}" }

// CheckHealth satisfies app.HealthModule (mounted automatically at GET /api/ext/${routeSlug}/_health).
func (*Handler) CheckHealth(context.Context) error { return nil }
${privacyMethod}
// Register mounts module HTTP routes on mux.
func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/ext/${routeSlug}/health", h.handleHealth)
	mux.HandleFunc("GET /api/ext/${routeSlug}/me", h.handleMe)${entityRouteMount}
}

func (h *Handler) handleHealth(w http.ResponseWriter, _ *http.Request) {
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"module": h.Name(),
		"ok":     true,
	})
}

func (h *Handler) handleMe(w http.ResponseWriter, r *http.Request) {
${routeFlagCheck}	if h.auth == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "authentication unavailable")
		return
	}
	viewer, status, message := h.auth.ProfileFromRequest(r.Context(), r)
	if status != 0 {
		httputil.WriteErr(w, status, message)
		return
	}
	if viewer == nil || viewer.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	h.mu.Lock()
	count := h.verified[viewer.ID]
	h.mu.Unlock()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"verifiedRuns": count})
}

func (h *Handler) onProblemVerified(${eventCtxName} context.Context, e domainevents.Event[domainevents.ProblemVerifiedPayload]) {
${eventFlagCheck}	h.mu.Lock()
	defer h.mu.Unlock()
	h.verified[e.ProfileID]++
}
`;

const nilGateArg = withFlag ? ', nil' : '';
const entityNilPoolArg = withEntity ? ', nil' : '';
const entityFactoryPoolSetup = withEntity
  ? `
			var pool *pgxpool.Pool
			if deps.DB != nil {
				pool = deps.DB.Pool()
			}`
  : '';
const entityFactoryPoolArg = withEntity ? ', pool' : '';
const entityPoolImport = withEntity ? '\n\t"github.com/jackc/pgx/v5/pgxpool"' : '';
const flagTestBlock = withFlag
  ? `
func TestFeatureFlagDisablesRoutesAndEvents(t *testing.T) {
	bus := domainevents.New(domainevents.Options{})
	t.Cleanup(func() { bus.Close(time.Second) })
	h := NewHandler(fakeAuth{viewer: &identitykit.Profile{ID: "learner-1"}}, bus${entityNilPoolArg}, func(context.Context, string) bool {
		return false
	})
	domainevents.Publish(bus, domainevents.ProblemVerified, "learner-1", domainevents.ProblemVerifiedPayload{ProblemID: "two-sum"})
	bus.Wait()
	if rec := serve(h, "/api/ext/${routeSlug}/me"); rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 when disabled, got %d", rec.Code)
	}
}
`
  : '';

const testSource = `package ${pkg}

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeAuth struct{ viewer *identitykit.Profile }

func (f fakeAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if f.viewer == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return f.viewer, 0, ""
}

func serve(h *Handler, path string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func TestHealthRoute(t *testing.T) {
	h := NewHandler(fakeAuth{}, nil${entityNilPoolArg}${nilGateArg})
	if err := h.CheckHealth(context.Background()); err != nil {
		t.Fatalf("CheckHealth failed: %v", err)
	}
	if rec := serve(h, "/api/ext/${routeSlug}/health"); rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
}

func TestMeRequiresSignIn(t *testing.T) {
	if rec := serve(NewHandler(fakeAuth{}, nil${entityNilPoolArg}${nilGateArg}), "/api/ext/${routeSlug}/me"); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}
}

func TestMeCountsVerifiedRunsFromEvents(t *testing.T) {
	bus := domainevents.New(domainevents.Options{})
	t.Cleanup(func() { bus.Close(time.Second) })
	h := NewHandler(fakeAuth{viewer: &identitykit.Profile{ID: "learner-1"}}, bus${entityNilPoolArg}${nilGateArg})

	domainevents.Publish(bus, domainevents.ProblemVerified, "learner-1", domainevents.ProblemVerifiedPayload{ProblemID: "two-sum"})
	domainevents.Publish(bus, domainevents.ProblemVerified, "someone-else", domainevents.ProblemVerifiedPayload{ProblemID: "two-sum"})
	bus.Wait()

	rec := serve(h, "/api/ext/${routeSlug}/me")
	var body struct {
		VerifiedRuns int \`json:"verifiedRuns"\`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s err=%v", rec.Code, rec.Body.String(), err)
	}
	if body.VerifiedRuns != 1 {
		t.Fatalf("verifiedRuns = %d, want 1", body.VerifiedRuns)
	}
}
${flagTestBlock}`;

const regSource = withFlag
  ? `package app

import (
	"context"

	"github.com/LinearBits/linear-bits/${pkgRel}"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"${entityPoolImport}
)

func init() {
	featureflags.MustRegisterExtensionFlag(featureflags.Definition{
		Key:            featureflags.Key(${pkg}.FeatureFlagKey),
		Label:          "${pascal}",
		Description:    "Enable the ${routeSlug} backend extension module.",
		DefaultEnabled: true,${flagDependenciesLine}
	})
	RegisterModule(ModuleSpec{
		Name:     "${routeSlug}",
		Category: "${category}",
		Flag:     featureflags.Key(${pkg}.FeatureFlagKey),${requiresLine}
		Factory: func(deps ModuleDeps) (Module, error) {
			// The module's own switch reads its whole chain (its flag and every
			// module it requires), so routes and event handlers stop together.
			gate := func(ctx context.Context, key string) bool {
				if key == ${pkg}.FeatureFlagKey {
					return deps.Enabled(ctx)
				}
				return featureflags.Enabled(ctx, deps.Gate, featureflags.Key(key))
			}${entityFactoryPoolSetup}
			return ${pkg}.NewHandler(deps.Sessions, deps.Events${entityFactoryPoolArg}, gate), nil
		},
	})
}
`
  : `package app

import (
	"github.com/LinearBits/linear-bits/${pkgRel}"${entityPoolImport}
)

func init() {
	RegisterModule(ModuleSpec{
		Name:     "${routeSlug}",
		Category: "${category}",${requiresLine}
		Factory: func(deps ModuleDeps) (Module, error) {${entityFactoryPoolSetup}
			return ${pkg}.NewHandler(deps.Sessions, deps.Events${entityFactoryPoolArg}), nil
		},
	})
}
`;

const privacySource = `package ${pkg}

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

// PrivacyPlan is what account erasure and the portability export do with
// platform.${pkg}_entries. The module loader registers it in the account-data
// plan when the module mounts, confined to this module's own tables and keys.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: privacy.ExtensionOwner("${routeSlug}"),
		ErasureRules: []privacy.ErasureRule{
			{
				Table:    "platform.${pkg}_entries",
				Column:   "profile_id",
				Action:   privacy.ErasureDelete,
				Optional: true,
			},
		},
		ExportQueries: []privacy.ExportQuery{
			{
				Key:      "${pkg}_entries",
				Table:    "platform.${pkg}_entries",
				Optional: true,
				SQL:      "select id, created_at from platform.${pkg}_entries where profile_id = $1 order by created_at desc",
			},
		},
	}
}
`;

const stamp = (() => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
})();
const migrationName = `${stamp}_${pkg}.sql`;
const migrationPath = join(repoRoot, 'backend', 'db', 'migrations', 'platform', migrationName);
const migrationSource = `-- Migration: platform/${migrationName}
-- Drop-in extension schema for the ${pascal} module (${pkg}). Its erasure and
-- export rules live in backend/${pkgRel}/privacy_plan.go.

create table if not exists platform.${pkg}_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_${pkg}_entries_profile_created
  on platform.${pkg}_entries (profile_id, created_at desc);
`;

if (dryRun) {
  console.log(`# (dry run) would write backend/${pkgRel}/handler.go`);
  console.log(handlerSource);
  console.log(`# (dry run) would write backend/${pkgRel}/handler_test.go`);
  console.log(testSource);
  console.log(`# (dry run) would write backend/internal/app/${pkg}.go`);
  console.log(regSource);
  if (withPrivacy) {
    console.log(`# (dry run) would write backend/${pkgRel}/privacy_plan.go`);
    console.log(privacySource);
    console.log(`# (dry run) would write backend/db/migrations/platform/${migrationName}`);
    console.log(migrationSource);
  }
} else {
  if (existsSync(pkgDir) || existsSync(regPath) || (withPrivacy && existsSync(privacyPath))) {
    console.error(`Module ${pkg} already exists.`);
    process.exit(1);
  }

  mkdirSync(pkgDir, { recursive: true });
  writeFileSync(handlerPath, handlerSource);
  writeFileSync(testPath, testSource);
  writeFileSync(regPath, regSource);
  if (withPrivacy) {
    writeFileSync(privacyPath, privacySource);
    mkdirSync(dirname(migrationPath), { recursive: true });
    writeFileSync(migrationPath, migrationSource, { flag: 'wx' });
  }
  console.log(`✓ created backend/${pkgRel}/handler.go`);
  console.log(`✓ created backend/${pkgRel}/handler_test.go`);
  console.log(`✓ created backend/internal/app/${pkg}.go`);
  if (withPrivacy) {
    console.log(`✓ created backend/${pkgRel}/privacy_plan.go`);
    console.log(`✓ created backend/db/migrations/platform/${migrationName}`);
    console.log('Next: apply the migration. Run make backend-sqlc-generate only after adding a query in backend/db/queries/.');
  }
  console.log(`Run: GOWORK=off go -C backend test ./${pkgRel} ./internal/app`);
}

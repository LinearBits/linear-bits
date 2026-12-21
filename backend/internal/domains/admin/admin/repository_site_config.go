package admin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
)

func (h *Handler) getSiteConfig(ctx context.Context) (map[string]any, error) {
	now := time.Now()
	raw, found, cached, gen := h.siteConfig.get(now)
	if !cached {
		err := h.db.Pool().QueryRow(ctx,
			`select value from public.site_config where key = 'siteLayout'`,
		).Scan(&raw)
		found = err == nil
		if err != nil && !database.IsNoRows(err) {
			return nil, err
		}
		h.siteConfig.put(now, raw, found, gen)
	}
	if !found {
		return defaultSiteConfig(), nil
	}
	var cfg map[string]any
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return defaultSiteConfig(), nil
	}
	return cfg, nil
}

func defaultSiteConfig() map[string]any {
	return map[string]any{
		"homeHeroPageSlug": "",
		"hubDefaultTab":    "learn",
		"maintenance": map[string]any{
			"enabled": false,
			"message": "",
		},
	}
}

func sanitizePublicSiteConfig(cfg map[string]any) map[string]any {
	out := map[string]any{}
	if slug, ok := cfg["homeHeroPageSlug"].(string); ok {
		out["homeHeroPageSlug"] = slug
	}
	if tab, ok := cfg["hubDefaultTab"].(string); ok {
		out["hubDefaultTab"] = tab
	}
	// Learners read maintenance from the same boot fetch as feature flags.
	if maintenance, ok := cfg["maintenance"].(map[string]any); ok {
		out["maintenance"] = maintenance
	}
	// The terms version is public by nature (it names a published document)
	// and the client compares it with the profile's accepted version.
	if terms, ok := cfg["legalTerms"].(map[string]any); ok {
		public := map[string]any{}
		for _, key := range []string{"version", "reviewedAt", "url", "effectiveAt"} {
			if v, ok := terms[key].(string); ok {
				public[key] = v
			}
		}
		out["legalTerms"] = public
	}
	// The learner banner reads the announcement from the same boot fetch.
	// Every field is allow-listed by name: the stored object may grow operator
	// notes later and none of that should ride along.
	if ann, ok := cfg["announcement"].(map[string]any); ok {
		out["announcement"] = publicAnnouncement(ann)
	}
	// Which solution languages Free members read is public by nature: the
	// learner app labels the others Pro, and the content API strips them.
	out[freeSolutionLanguagesKey] = FreeSolutionLanguagesOf(cfg)
	// The Library's lead rows are public by nature: every learner sees them.
	// Absent stays absent so the client keeps its built-in default; a stored
	// empty list means the operator pinned nothing.
	if _, ok := cfg[libraryPinsKey]; ok {
		out[libraryPinsKey] = LibraryPinsOf(cfg)
	}
	// The Jobs block configures public pages (the extension's store links,
	// the board's opening view). Absent stays absent so the client keeps its
	// defaults; anything unusable inside it is dropped field by field.
	if jobs, ok := cfg[jobsSiteConfigKey].(map[string]any); ok {
		out[jobsSiteConfigKey] = publicJobsConfig(jobs)
	}
	// Optional public branding overrides (contactEmail, authorName). Absent
	// stays absent so clients keep their build/env operator defaults.
	if brand := runtimeconfig.PublicBrandMap(cfg); brand != nil {
		out[runtimeconfig.BrandKey] = brand
	}
	// runtimeconfig.LimitsKey is intentionally omitted here: operational limits
	// stay admin-only on GET/PUT /api/admin/config/site.
	return out
}

// libraryPinsKey is the siteLayout field listing the catalog item ids the
// Library shows first, in operator order.
const libraryPinsKey = "libraryPins"

const maxLibraryPins = 100

var libraryPinPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,199}$`)

// LibraryPinsOf reads the pinned item ids from a stored siteLayout document:
// trimmed, de-duplicated, in operator order, unusable entries dropped.
func LibraryPinsOf(cfg map[string]any) []string {
	raw, _ := cfg[libraryPinsKey].([]any)
	clean := make([]string, 0, len(raw))
	for _, item := range raw {
		s, ok := item.(string)
		if !ok {
			continue
		}
		s = strings.TrimSpace(s)
		if libraryPinPattern.MatchString(s) && !slices.Contains(clean, s) {
			clean = append(clean, s)
		}
		if len(clean) == maxLibraryPins {
			break
		}
	}
	return clean
}

func validateLibraryPinsPatch(value any) error {
	arr, ok := value.([]any)
	if !ok {
		return fmt.Errorf("libraryPins must be an array of item ids")
	}
	if len(arr) > maxLibraryPins {
		return fmt.Errorf("libraryPins cannot exceed %d items", maxLibraryPins)
	}
	seen := make(map[string]bool, len(arr))
	for _, item := range arr {
		s, ok := item.(string)
		if !ok || !libraryPinPattern.MatchString(strings.TrimSpace(s)) {
			return fmt.Errorf("libraryPins items must be catalog item ids like \"two-sum-sorted\"")
		}
		if seen[strings.TrimSpace(s)] {
			return fmt.Errorf("libraryPins lists %q twice", s)
		}
		seen[strings.TrimSpace(s)] = true
	}
	return nil
}

// freeSolutionLanguagesKey is the siteLayout field listing the solution
// languages every viewer reads; the rest need the extra_solutions feature.
const freeSolutionLanguagesKey = "freeSolutionLanguages"

// defaultFreeSolutionLanguages is what Free reads before an operator chooses.
var defaultFreeSolutionLanguages = []string{"python"}

const maxFreeSolutionLanguages = 10

var solutionLanguagePattern = regexp.MustCompile(`^[a-z][a-z0-9+#]{0,19}$`)

// FreeSolutionLanguagesOf reads the free solution languages from a stored
// siteLayout document: lowercased, de-duplicated, in operator order, or the
// default when the field is absent or holds nothing usable.
func FreeSolutionLanguagesOf(cfg map[string]any) []string {
	raw, _ := cfg[freeSolutionLanguagesKey].([]any)
	clean := make([]string, 0, len(raw))
	for _, item := range raw {
		s, ok := item.(string)
		if !ok {
			continue
		}
		s = strings.ToLower(strings.TrimSpace(s))
		if solutionLanguagePattern.MatchString(s) && !slices.Contains(clean, s) {
			clean = append(clean, s)
		}
	}
	if len(clean) == 0 {
		return slices.Clone(defaultFreeSolutionLanguages)
	}
	return clean
}

// FreeSolutionLanguages is the live list, read through the 5s site-config
// cache so every replica follows a save within seconds. A failed read keeps
// the default rather than opening every language.
func (h *Handler) FreeSolutionLanguages(ctx context.Context) []string {
	if h == nil || h.db == nil {
		return slices.Clone(defaultFreeSolutionLanguages)
	}
	cfg, err := h.getSiteConfig(ctx)
	if err != nil {
		return slices.Clone(defaultFreeSolutionLanguages)
	}
	return FreeSolutionLanguagesOf(cfg)
}

// RuntimeLimits returns live operational ceilings from siteLayout through the
// 5s site-config cache, falling back to safe defaults if unreadable.
func (h *Handler) RuntimeLimits(ctx context.Context) runtimeconfig.Limits {
	if h == nil || h.db == nil {
		return runtimeconfig.DefaultLimits()
	}
	cfg, err := h.getSiteConfig(ctx)
	if err != nil {
		return runtimeconfig.DefaultLimits()
	}
	return runtimeconfig.EffectiveLimits(cfg)
}

func validateFreeSolutionLanguagesPatch(value any) error {
	arr, ok := value.([]any)
	if !ok {
		return fmt.Errorf("freeSolutionLanguages must be an array of language ids")
	}
	if len(arr) == 0 {
		return fmt.Errorf("freeSolutionLanguages needs at least one language")
	}
	if len(arr) > maxFreeSolutionLanguages {
		return fmt.Errorf("freeSolutionLanguages cannot exceed %d languages", maxFreeSolutionLanguages)
	}
	for _, item := range arr {
		s, ok := item.(string)
		if !ok || !solutionLanguagePattern.MatchString(strings.ToLower(strings.TrimSpace(s))) {
			return fmt.Errorf("freeSolutionLanguages items must be language ids like \"go\" or \"python\"")
		}
	}
	return nil
}

// publicAnnouncement projects the stored announcement into the shape the
// learner banner renders. Missing fields take their zero so the client never
// branches on an absent key.
func publicAnnouncement(ann map[string]any) map[string]any {
	enabled, _ := ann["enabled"].(bool)
	id, _ := ann["id"].(string)
	message, _ := ann["message"].(string)
	href, _ := ann["href"].(string)
	tone, _ := ann["tone"].(string)
	if !announcementTones[tone] {
		tone = "info"
	}
	dismissible := true
	if v, ok := ann["dismissible"].(bool); ok {
		dismissible = v
	}
	return map[string]any{
		"enabled":     enabled,
		"id":          id,
		"message":     message,
		"href":        href,
		"tone":        tone,
		"dismissible": dismissible,
	}
}

var announcementTones = map[string]bool{"info": true, "warning": true, "success": true}

// safeSiteHref accepts a same-site path or an https URL for a banner link;
// anything else (javascript:, http:, data:, a protocol-relative `//host` or
// its backslash twin `/\host`, which browsers read the same way) is refused
// at validation. A path form must parse with no scheme and no host.
func safeSiteHref(href string) bool {
	if href == "" {
		return true
	}
	if strings.HasPrefix(href, "/") {
		if strings.HasPrefix(href, "//") || strings.HasPrefix(href, `/\`) {
			return false
		}
		u, err := url.Parse(href)
		return err == nil && u.Scheme == "" && u.Host == ""
	}
	return strings.HasPrefix(href, "https://")
}

func validateLegalTermsPatch(value any) error {
	terms, ok := value.(map[string]any)
	if !ok {
		return fmt.Errorf("legalTerms must be an object")
	}
	version, ok := terms["version"].(string)
	if !ok || strings.TrimSpace(version) == "" || len([]rune(version)) > 40 {
		return fmt.Errorf("legalTerms.version must be a non-empty string of at most 40 characters")
	}
	for key, nested := range terms {
		switch key {
		case "version":
		case "url":
			href, ok := nested.(string)
			if !ok || len([]rune(href)) > 300 || !safeSiteHref(href) {
				return fmt.Errorf("legalTerms.url must be a relative or https URL of at most 300 characters")
			}
		case "effectiveAt", "reviewedAt":
			at, ok := nested.(string)
			if !ok {
				return fmt.Errorf("legalTerms.%s must be an RFC 3339 timestamp", key)
			}
			if at != "" {
				if _, err := time.Parse(time.RFC3339, at); err != nil {
					return fmt.Errorf("legalTerms.%s must be an RFC 3339 timestamp", key)
				}
			}
		default:
			return fmt.Errorf("unknown legalTerms field %q", key)
		}
	}
	return nil
}

func validateAnnouncementPatch(value any) error {
	ann, ok := value.(map[string]any)
	if !ok {
		return fmt.Errorf("announcement must be an object")
	}
	for key, nested := range ann {
		switch key {
		case "enabled", "dismissible":
			if _, ok := nested.(bool); !ok {
				return fmt.Errorf("announcement.%s must be a boolean", key)
			}
		case "id":
			id, ok := nested.(string)
			if !ok || len([]rune(id)) > 64 {
				return fmt.Errorf("announcement.id must be a string of at most 64 characters")
			}
		case "message":
			message, ok := nested.(string)
			if !ok || len([]rune(message)) > 500 {
				return fmt.Errorf("announcement.message must be a string of at most 500 characters")
			}
		case "href":
			href, ok := nested.(string)
			if !ok || len([]rune(href)) > 300 || !safeSiteHref(href) {
				return fmt.Errorf("announcement.href must be a relative or https URL of at most 300 characters")
			}
		case "tone":
			tone, ok := nested.(string)
			if !ok || !announcementTones[tone] {
				return fmt.Errorf("announcement.tone must be info, warning, or success")
			}
		default:
			return fmt.Errorf("unknown announcement field %q", key)
		}
	}
	return nil
}

// applyRunAttestationFlag overlays the SPA run_attestation flag from pad-api
// capability. When the secret is unset the flag is forced off (endpoints 503).
// When the secret is set, the flag defaults on unless an admin explicitly
// wrote false into site_config.
func applyRunAttestationFlag(public map[string]any, configured bool) {
	if public == nil {
		return
	}
	flags, _ := public["featureFlags"].(map[string]any)
	if flags == nil {
		flags = map[string]any{}
		public["featureFlags"] = flags
	}
	if !configured {
		flags["run_attestation"] = false
		return
	}
	if v, ok := flags["run_attestation"]; ok {
		if b, isBool := v.(bool); isBool && !b {
			return // admin kill switch
		}
	}
	flags["run_attestation"] = true
}

// deepMergeConfig recursively merges patch into dst so a PATCH touching one
// nested key (e.g. a single featureFlag) does not clobber sibling keys.
func deepMergeConfig(dst, patch map[string]any) {
	for k, v := range patch {
		if vMap, ok := v.(map[string]any); ok {
			if existing, ok := dst[k].(map[string]any); ok {
				deepMergeConfig(existing, vMap)
				continue
			}
		}
		dst[k] = v
	}
}

func validateSiteConfigPatch(patch map[string]any) error {
	for key, value := range patch {
		switch key {
		case "homeHeroPageSlug":
			slug, ok := value.(string)
			if !ok || len([]rune(slug)) > 200 {
				return fmt.Errorf("homeHeroPageSlug must be a string of at most 200 characters")
			}
		case "hubDefaultTab":
			tab, ok := value.(string)
			if !ok || tab != "learn" {
				return fmt.Errorf("hubDefaultTab must be learn")
			}
		case "maintenance":
			maintenance, ok := value.(map[string]any)
			if !ok {
				return fmt.Errorf("maintenance must be an object")
			}
			for nestedKey, nestedValue := range maintenance {
				switch nestedKey {
				case "enabled":
					if _, ok := nestedValue.(bool); !ok {
						return fmt.Errorf("maintenance.enabled must be a boolean")
					}
				case "message":
					message, ok := nestedValue.(string)
					if !ok || len([]rune(message)) > 500 {
						return fmt.Errorf("maintenance.message must be a string of at most 500 characters")
					}
				default:
					return fmt.Errorf("unknown maintenance field %q", nestedKey)
				}
			}
		case "legalTerms":
			if err := validateLegalTermsPatch(value); err != nil {
				return err
			}
		case "announcement":
			if err := validateAnnouncementPatch(value); err != nil {
				return err
			}
		case freeSolutionLanguagesKey:
			if err := validateFreeSolutionLanguagesPatch(value); err != nil {
				return err
			}
		case libraryPinsKey:
			if err := validateLibraryPinsPatch(value); err != nil {
				return err
			}
		case jobsSiteConfigKey:
			if err := validateJobsSiteConfigPatch(value); err != nil {
				return err
			}
		case runtimeconfig.BrandKey:
			if err := runtimeconfig.ValidateBrandPatch(value); err != nil {
				return err
			}
		case runtimeconfig.LimitsKey:
			if err := runtimeconfig.ValidateLimitsPatch(value); err != nil {
				return err
			}
		case "featureFlags":
			return fmt.Errorf("featureFlags must be changed through the feature flag API")
		default:
			return fmt.Errorf("unknown site config field %q", key)
		}
	}
	return nil
}

// siteConfigInputError marks a rejected patch, so the handler can tell a 400
// from a database failure.
type siteConfigInputError struct{ err error }

func (e siteConfigInputError) Error() string { return e.err.Error() }
func (e siteConfigInputError) Unwrap() error { return e.err }

// siteConfigVersion is the optimistic-concurrency token for the stored
// siteLayout document: a content hash, not updated_at, so the cached read path
// (which never sees the row's timestamp) and the locked write path agree.
// json.Marshal sorts map keys at every depth, so equal documents hash equal
// whatever key order Postgres hands back.
func siteConfigVersion(cfg map[string]any) string {
	if cfg == nil {
		cfg = defaultSiteConfig()
	}
	raw, err := json.Marshal(cfg)
	if err != nil {
		return ""
	}
	digest := sha256.Sum256(raw)
	return hex.EncodeToString(digest[:12])
}

// siteConfigConflictError is a save whose expected version is no longer the
// stored one — another operator (or tab) saved in between. It carries the
// stored document so the handler can answer 409 with what is live now.
type siteConfigConflictError struct{ current map[string]any }

func (siteConfigConflictError) Error() string {
	return "site config changed since it was loaded; reload and try again"
}

// mergeSiteConfig applies patch under a row lock. A non-empty expectedVersion
// must match the stored document's siteConfigVersion or nothing is written; an
// empty one is an unconditional save, which the PUT handler no longer accepts.
func (h *Handler) mergeSiteConfig(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	patch json.RawMessage,
	expectedVersion string,
) (map[string]any, error) {
	var patchObj map[string]any
	if err := json.Unmarshal(patch, &patchObj); err != nil {
		return nil, siteConfigInputError{fmt.Errorf("config must be a JSON object")}
	}
	if patchObj == nil {
		return nil, siteConfigInputError{fmt.Errorf("config must be a JSON object")}
	}
	if err := validateSiteConfigPatch(patchObj); err != nil {
		return nil, siteConfigInputError{err}
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	defaultRaw, err := json.Marshal(defaultSiteConfig())
	if err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
insert into public.site_config (key, value, updated_at)
values ('siteLayout', $1::jsonb, now())
on conflict (key) do nothing`, defaultRaw); err != nil {
		return nil, err
	}
	var beforeRaw []byte
	if err := tx.QueryRow(ctx, `
select value from public.site_config where key = 'siteLayout' for update`).Scan(&beforeRaw); err != nil {
		return nil, err
	}
	if expectedVersion != "" {
		// Parsed exactly as getSiteConfig parses it, so the version compared
		// here is the version the GET handed out.
		var stored map[string]any
		if err := json.Unmarshal(beforeRaw, &stored); err != nil || stored == nil {
			stored = defaultSiteConfig()
		}
		if siteConfigVersion(stored) != expectedVersion {
			return nil, siteConfigConflictError{current: stored}
		}
	}
	current := defaultSiteConfig()
	if err := json.Unmarshal(beforeRaw, &current); err != nil || current == nil {
		current = defaultSiteConfig()
	}
	deepMergeConfig(current, patchObj)
	afterRaw, err := json.Marshal(current)
	if err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
update public.site_config set value = $1::jsonb, updated_at = now() where key = 'siteLayout'`, afterRaw); err != nil {
		return nil, err
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: auditConfig, Resource: "site_config", RecordID: "siteLayout",
		Summary: "Updated site config", Before: json.RawMessage(beforeRaw), After: json.RawMessage(afterRaw),
	}); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	h.siteConfig.invalidate()
	if h.catalogCache != nil {
		h.catalogCache.InvalidateCatalogCache()
	}
	return current, nil
}

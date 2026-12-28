package profile

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"reflect"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// settingsMerger is a Store that applies a settings patch under a row lock.
// Without it two PUTs racing from different tabs each merge into the same
// snapshot and the later write drops the keys the earlier one added.
type settingsMerger interface {
	MergeProfileSettings(ctx context.Context, profileID string, merge func(existing json.RawMessage) (json.RawMessage, error)) (json.RawMessage, error)
}

var errSettingsTooLarge = errors.New("settings too large")

// errSettingsConflict: a document setting changed since the client read it.
var errSettingsConflict = errors.New("settings changed since they were read")

// revisionedSettingsKeys are the document-sized settings a client saves whole,
// possibly from two tabs at once. Each change bumps the key's counter under
// settingsRevisionsKey; a PUT naming expectedRevisions is refused (409) when
// another write moved one of them since the client read it, instead of the
// later tab silently replacing the earlier tab's document.
var revisionedSettingsKeys = map[string]bool{
	"memoryAlphabet":        true,
	"memoryAlphabetStories": true,
	"memoryAlphabetRoom":    true,
	"roomsStudio":           true,
	"typeAlongPrefs":        true,
	"learnProfile":          true,
	// Jobs keeps its saved searches and presets under one namespace.
	"jobs": true,
}

const (
	settingsRevisionsKey = "settingsRevisions"
	expectedRevisionsKey = "expectedRevisions"
)

// takeExpectedRevisions removes the request-only expectedRevisions entry from
// patch and returns it. ok is false when it is malformed or names a key that
// carries no revision.
func takeExpectedRevisions(patch map[string]any) (map[string]int64, bool) {
	raw, exists := patch[expectedRevisionsKey]
	delete(patch, expectedRevisionsKey)
	if !exists || raw == nil {
		return nil, true
	}
	entries, ok := raw.(map[string]any)
	if !ok {
		return nil, false
	}
	out := make(map[string]int64, len(entries))
	for key, value := range entries {
		n, isNumber := value.(float64)
		if !revisionedSettingsKeys[key] || !isNumber || n < 0 || n != math.Trunc(n) {
			return nil, false
		}
		out[key] = int64(n)
	}
	return out, true
}

// storedSettingsRevisions reads the counters from a stored document; a key
// with no counter is at revision 0.
func storedSettingsRevisions(value any) map[string]int64 {
	out := map[string]int64{}
	entries, _ := value.(map[string]any)
	for key, raw := range entries {
		if n, ok := raw.(float64); ok && revisionedSettingsKeys[key] {
			out[key] = int64(n)
		}
	}
	return out
}

// mergeProfileSettingsPatch folds patch into the stored document; a nil value
// deletes its key. expected (key -> revision the client read) refuses the
// merge with errSettingsConflict when a stored revision has moved on.
func mergeProfileSettingsPatch(existingRaw json.RawMessage, patch map[string]any, expected map[string]int64) (json.RawMessage, error) {
	merged := map[string]any{}
	if len(existingRaw) > 0 {
		if err := json.Unmarshal(existingRaw, &merged); err != nil {
			slog.Warn("profile: corrupt stored settings JSON reset during merge", "error", err)
		}
		if merged == nil {
			merged = map[string]any{}
		}
	}
	// The request cap bounds the patch, not the document: every PUT merges
	// into what is stored, so the result has to be capped too or a key per
	// request grows it without limit. A document stored before this check
	// existed may already be over the cap; it stays editable, but an edit may
	// not make it bigger.
	limit := maxSettingsBytes
	if len(existingRaw) > limit {
		if before, err := json.Marshal(merged); err == nil && len(before) > limit {
			limit = len(before)
		}
	}
	revisions := storedSettingsRevisions(merged[settingsRevisionsKey])
	for key, want := range expected {
		if revisions[key] != want {
			return nil, errSettingsConflict
		}
	}
	for k, v := range patch {
		if revisionedSettingsKeys[k] && !reflect.DeepEqual(merged[k], v) {
			revisions[k]++
		}
		if v == nil {
			delete(merged, k)
			continue
		}
		merged[k] = v
	}
	if len(revisions) > 0 {
		merged[settingsRevisionsKey] = revisions
	}
	out, err := json.Marshal(merged)
	if err != nil {
		return nil, err
	}
	if len(out) > limit {
		return nil, errSettingsTooLarge
	}
	return out, nil
}

// HandleProfileSettings serves GET/PUT /api/profiles/me/settings.
func (h *Handler) handleProfileSettings(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if code, msg := requireSignedInProfile(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}

	switch r.Method {
	case http.MethodGet:
		raw, err := h.repo.GetProfileSettings(ctx, p.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", p.ID)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(raw)

	case http.MethodPut:
		r.Body = http.MaxBytesReader(w, r.Body, maxSettingsBytes)
		var raw json.RawMessage
		if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
			writeBodyDecodeError(w, err, "invalid json")
			return
		}
		// jsonb refuses a NUL (22P05): a key or value carrying one failed the
		// save with a 500 on every retry.
		safe, safeErr := database.JSONBSafe(raw)
		if safeErr != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
			return
		}
		var patch map[string]any
		if err := json.Unmarshal(safe, &patch); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "settings must be a JSON object")
			return
		}
		if !validProfileSettings(patch) {
			httputil.WriteErr(w, http.StatusBadRequest, "programmingLanguage must be go, java, or python")
			return
		}
		expected, ok := takeExpectedRevisions(patch)
		if !ok {
			httputil.WriteErr(w, http.StatusBadRequest, "expectedRevisions must map document settings to revision numbers")
			return
		}
		// The server owns the counters; a client echoing a read back must not reset them.
		delete(patch, settingsRevisionsKey)
		// Merge with existing settings so partial PUTs do not wipe unrelated keys.
		merge := func(existing json.RawMessage) (json.RawMessage, error) {
			return mergeProfileSettingsPatch(existing, patch, expected)
		}
		var (
			out json.RawMessage
			err error
		)
		if locked, ok := h.repo.(settingsMerger); ok {
			out, err = locked.MergeProfileSettings(ctx, p.ID, merge)
		} else {
			existingRaw, loadErr := h.repo.GetProfileSettings(ctx, p.ID)
			if loadErr != nil {
				httputil.LogAndWriteErrForRequest(w, r, loadErr, http.StatusInternalServerError, "load failed", "profile_id", p.ID)
				return
			}
			if out, err = merge(existingRaw); err == nil {
				err = h.repo.SaveProfileSettings(ctx, p.ID, out)
			}
		}
		if errors.Is(err, errSettingsTooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "settings too large")
			return
		}
		if errors.Is(err, errSettingsConflict) {
			httputil.WriteErr(w, http.StatusConflict, "settings changed since they were read; reload and retry")
			return
		}
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed", "profile_id", p.ID)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(out)

	default:
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

// handleProfileIntegrations serves GET /api/profiles/me/integrations.
func (h *Handler) handleProfileIntegrations(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, code, msg := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if code, msg := requireSignedInProfile(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if h.writeProfileIntegrationsV2(w, r, p) {
		return
	}
	status, err := h.repo.OpenAIKeyStatus(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", p.ID)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, openAIKeyStatusResponse{
		OpenAI: status,
	})
}

type openAIKeyStatusResponse struct {
	OpenAI OpenAIKeyIntegrationStatus `json:"openai"`
}

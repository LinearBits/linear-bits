package admin

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxFeatureFlagBatch = 50

type featureFlagChangeInput struct {
	Key             featureflags.Key `json:"key"`
	Enabled         *bool            `json:"enabled,omitempty"`
	Reset           bool             `json:"reset,omitempty"`
	ExpectedVersion int64            `json:"expectedVersion"`
}

type featureFlagBatchInput struct {
	Reason  string                   `json:"reason"`
	Changes []featureFlagChangeInput `json:"changes"`
}

func (h *Handler) registerFeatureFlagRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/feature-flags", h.handleListFeatureFlags)
	mux.HandleFunc("PATCH /api/admin/feature-flags", h.handlePatchFeatureFlags)
}

func writeFeatureFlagSnapshot(w http.ResponseWriter, status int, snapshot featureflags.Snapshot) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("ETag", snapshot.ETag)
	httputil.WriteJSON(w, status, featureFlagsSnapshotResponse{
		Flags:          snapshot.Flags,
		ETag:           snapshot.ETag,
		StoreAvailable: snapshot.StoreAvailable,
		// storeAvailable is the availability these values were resolved
		// against; storeDegraded says the newest read of the override store
		// failed and they are the last known ones. Without the second field the
		// console showed healthy storage right through an outage.
		StoreDegraded: snapshot.StoreDegraded,
	})
}

func (h *Handler) handleListFeatureFlags(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewFeatureFlags); !ok {
		return
	}
	if h.flags == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feature flag store unavailable")
		return
	}
	writeFeatureFlagSnapshot(w, http.StatusOK, h.flags.Snapshot(r.Context()))
}

func (h *Handler) handlePatchFeatureFlags(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageFeatureFlags)
	if !ok {
		return
	}
	if h.flags == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feature flag store unavailable")
		return
	}
	var input featureFlagBatchInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid feature flag update")
		return
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid feature flag update")
		return
	}
	input.Reason = strings.TrimSpace(input.Reason)
	if len(input.Changes) == 0 || len(input.Changes) > maxFeatureFlagBatch {
		httputil.WriteErr(w, http.StatusBadRequest, "changes must contain 1 to 50 flags")
		return
	}
	changes := make([]featureflags.Change, 0, len(input.Changes))
	keys := make([]string, 0, len(input.Changes))
	for _, change := range input.Changes {
		// Core flags only. ApplyChanges also accepts registered ext_* keys,
		// which are the owner's alone (PATCH /api/admin/extensions/flags); a
		// delegated flags:manage grant reached them through this route.
		if _, ok := featureflags.DefinitionFor(change.Key); !ok {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown feature flag: "+string(change.Key))
			return
		}
		changes = append(changes, featureflags.Change{
			Key: change.Key, Enabled: change.Enabled, Reset: change.Reset,
			ExpectedVersion: change.ExpectedVersion,
		})
		keys = append(keys, string(change.Key))
	}
	sort.Strings(keys)

	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feature flag update failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	before, err := h.flags.SnapshotTx(r.Context(), tx)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feature flag query failed")
		return
	}
	if err := h.flags.ApplyChanges(r.Context(), tx, changes, input.Reason, actor.ID); err != nil {
		switch {
		case errors.Is(err, featureflags.ErrConflict):
			httputil.WriteErr(w, http.StatusConflict, err.Error())
		case errors.Is(err, featureflags.ErrUnknownKey), strings.Contains(err.Error(), "reason"),
			strings.Contains(err.Error(), "duplicate"), strings.Contains(err.Error(), "must provide"),
			strings.Contains(err.Error(), "expectedVersion"):
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feature flag update failed")
		}
		return
	}
	after, err := h.flags.SnapshotTx(r.Context(), tx)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feature flag query failed")
		return
	}
	beforeRaw, _ := json.Marshal(featureFlagStatesFor(before, keys))
	afterRaw, _ := json.Marshal(featureFlagStatesFor(after, keys))
	entry := auditEntry{
		Action: auditConfig, Resource: "feature_flags", RecordID: strings.Join(keys, ","),
		Summary: "Changed feature flags: " + strings.Join(keys, ", ") + " — " + input.Reason,
		Before:  beforeRaw, After: afterRaw,
	}
	if err := insertAudit(r.Context(), tx, actor, r, entry); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feature flag audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feature flag update failed")
		return
	}
	h.flags.Invalidate()
	writeFeatureFlagSnapshot(w, http.StatusOK, h.flags.Snapshot(r.Context()))
}

func featureFlagStatesFor(snapshot featureflags.Snapshot, keys []string) []featureflags.State {
	out := make([]featureflags.State, 0, len(keys))
	for _, raw := range keys {
		if state, ok := snapshot.State(featureflags.Key(raw)); ok {
			out = append(out, state)
		}
	}
	return out
}

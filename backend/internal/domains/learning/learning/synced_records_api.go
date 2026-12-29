package learning

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Synced record routes, one per collection. Each declares the personalization
// entitlement (enforced by the composition root's route guard) and needs a
// signed-in account, and only reads or writes
// the caller's own rows.
//
//	GET /api/learning/<collection> -> {"records": [{"key", "body", "updatedAt"}]}
//	PUT /api/learning/<collection>    {"records": [...], "deleted": [{"key", "updatedAt"}]}
//	                               -> {"saved": n, "deleted": n}

// syncedRecordBodyBytes sits just over the client's 2 MiB request ceiling.
const syncedRecordBodyBytes = (2 << 20) + 64<<10

type syncedRecordStore interface {
	ListSyncedRecords(ctx context.Context, ownerID, collection string) ([]SyncedRecordDTO, error)
	SaveSyncedRecords(
		ctx context.Context,
		ownerID, collection string,
		records []SyncedRecordDTO,
		deleted []SyncedRecordDeleteDTO,
		limits SyncedRecordLimits,
	) (SyncedRecordsSaveResult, error)
}

// Literal patterns: the release-flag tests read route registrations from source.
func (h *Handler) registerSyncedRecordRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	saved.HandleFunc("GET /api/learning/scratch-pads", h.learnGated(h.handleGetSyncedRecords(SyncedCollectionScratchPads)))
	saved.HandleFunc("PUT /api/learning/scratch-pads", h.learnGated(h.handlePutSyncedRecords(SyncedCollectionScratchPads)))
	saved.HandleFunc("GET /api/learning/run-history", h.learnGated(h.handleGetSyncedRecords(SyncedCollectionRunHistory)))
	saved.HandleFunc("PUT /api/learning/run-history", h.learnGated(h.handlePutSyncedRecords(SyncedCollectionRunHistory)))
	saved.HandleFunc("GET /api/learning/typealong-records", h.learnGated(h.handleGetSyncedRecords(SyncedCollectionTypeAlongRecord)))
	saved.HandleFunc("PUT /api/learning/typealong-records", h.learnGated(h.handlePutSyncedRecords(SyncedCollectionTypeAlongRecord)))
}

func (h *Handler) handleGetSyncedRecords(collection string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		owner, ok := h.ownerProfile(w, r)
		if !ok {
			return
		}
		store, ok := storeOrUnavailable[syncedRecordStore](h, w, "saved records unavailable")
		if !ok {
			return
		}
		records, err := store.ListSyncedRecords(r.Context(), owner.ID, collection)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if records == nil {
			records = []SyncedRecordDTO{}
		}
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusOK, syncedRecordsResponse{Records: records})
	}
}

func (h *Handler) handlePutSyncedRecords(collection string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		owner, ok := h.ownerProfile(w, r)
		if !ok {
			return
		}
		store, ok := storeOrUnavailable[syncedRecordStore](h, w, "saved records unavailable")
		if !ok {
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, syncedRecordBodyBytes)
		var body struct {
			Records []SyncedRecordDTO       `json:"records"`
			Deleted []SyncedRecordDeleteDTO `json:"deleted"`
		}
		if !decode(w, r, &body) {
			return
		}
		if len(body.Records) > maxSyncedRecordPush || len(body.Deleted) > maxSyncedRecordPush {
			httputil.WriteErr(w, http.StatusBadRequest, "too many records")
			return
		}
		limits := DefaultSyncedRecordLimits
		latest := time.Now().Add(syncedRecordFutureSkew)
		seen := make(map[string]bool, len(body.Records))
		for i := range body.Records {
			rec := &body.Records[i]
			if !validSyncedRecordKey(rec.Key) || seen[rec.Key] {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid record key")
				return
			}
			seen[rec.Key] = true
			trimmed := bytes.TrimSpace(rec.Body)
			if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
				httputil.WriteErr(w, http.StatusBadRequest, "record body required")
				return
			}
			// A run's output or a pad can hold a NUL or half an emoji, which
			// jsonb refuses. Refusing the record failed its whole chunk on every
			// push, so the collection never synced again.
			safe, err := database.JSONBSafe(trimmed)
			if err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid record body")
				return
			}
			trimmed = safe
			if len(trimmed) > limits.MaxRecordBytes {
				httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "record too large")
				return
			}
			if rec.UpdatedAt.IsZero() {
				httputil.WriteErr(w, http.StatusBadRequest, "record updatedAt required")
				return
			}
			if rec.UpdatedAt.After(latest) {
				rec.UpdatedAt = latest
			}
			rec.Body = trimmed
		}
		for i := range body.Deleted {
			del := &body.Deleted[i]
			if !validSyncedRecordKey(del.Key) || seen[del.Key] {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid deleted key")
				return
			}
			if del.UpdatedAt.IsZero() || del.UpdatedAt.After(latest) {
				del.UpdatedAt = latest
			}
		}
		result, err := store.SaveSyncedRecords(r.Context(), owner.ID, collection, body.Records, body.Deleted, limits)
		switch {
		case errors.Is(err, ErrSyncedRecordQuota):
			httputil.WriteErr(w, http.StatusConflict, "saved records full")
			return
		case errors.Is(err, ErrSyncedRecordTooLarge):
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "record too large")
			return
		case errors.Is(err, ErrSyncedRecordInvalid):
			httputil.WriteErr(w, http.StatusBadRequest, "record cannot be stored")
			return
		case err != nil:
			h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, result)
	}
}

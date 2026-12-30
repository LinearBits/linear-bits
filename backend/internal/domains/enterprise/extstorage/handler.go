// Package extstorage serves host.accountStorage: small JSON values a frontend
// extension keeps per signed-in account, so an extension can sync across
// devices without shipping a backend module or a migration.
//
//	GET    /api/extension-storage/{extension}         -> {"keys": [...]}
//	GET    /api/extension-storage/{extension}/{key}   -> {"value": ...} or 404
//	PUT    /api/extension-storage/{extension}/{key}   {"value": ...} -> 204
//	DELETE /api/extension-storage/{extension}/{key}   -> 204
//
// Every route requires a signed-in, non-guest account and only ever reads or
// writes that account's rows.
package extstorage

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/extkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	// MaxValueBytes bounds one value as sent.
	MaxValueBytes = 32 << 10
	maxBodyBytes  = MaxValueBytes + 1024
	// MaxExtensionIDLength matches the plugin SDK's limit on pack IDs.
	MaxExtensionIDLength = 200
)

// Limits bound what one account can store. Byte sizes are measured on the
// stored jsonb text, which can be longer than the JSON that was sent.
type Limits struct {
	MaxStoredValueBytes int
	MaxKeysPerExtension int
	// Account-wide caps, because extension IDs are not checked against the
	// installed packs: without them, made-up IDs would multiply the
	// per-extension cap.
	MaxKeysPerAccount  int
	MaxBytesPerAccount int64
	expectedVersion    string
}

// DefaultLimits are the limits documented in docs/EXTENDING.md.
var DefaultLimits = Limits{
	MaxStoredValueBytes: 2 * MaxValueBytes,
	MaxKeysPerExtension: 100,
	MaxKeysPerAccount:   1000,
	MaxBytesPerAccount:  1 << 20,
}

var (
	extensionIDPattern = regexp.MustCompile(`^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`)
	keyPattern         = regexp.MustCompile(`^[A-Za-z0-9._:-]{1,128}$`)

	// ErrNotFound is returned by Store.Get for a missing key.
	ErrNotFound = errors.New("extstorage: not found")
	// ErrKeyLimit: a new key would exceed Limits.MaxKeysPerExtension.
	ErrKeyLimit = errors.New("extstorage: key limit reached")
	// ErrAccountQuota: the write would exceed the account-wide limits.
	ErrAccountQuota = errors.New("extstorage: account storage full")
	// ErrValueTooLarge: the stored form exceeds Limits.MaxStoredValueBytes.
	ErrValueTooLarge = errors.New("extstorage: value too large")
	// ErrInvalidValue: valid JSON that Postgres cannot store as jsonb.
	ErrInvalidValue   = errors.New("extstorage: value cannot be stored")
	ErrVersionChanged = errors.New("extstorage: stored value changed")
)

// Store persists values. Implementations scope every call to profileID.
type Store interface {
	Keys(ctx context.Context, profileID, extensionID string) ([]string, error)
	Get(ctx context.Context, profileID, extensionID, key string) (json.RawMessage, error)
	Put(ctx context.Context, profileID, extensionID, key string, value json.RawMessage, limits Limits) error
	Delete(ctx context.Context, profileID, extensionID, key string) error
}

// Handler serves the extension storage API.
type Handler struct {
	store  Store
	auth   identitykit.Authenticator
	limits Limits
}

// NewHandler returns a Handler with DefaultLimits. A nil store or
// authenticator answers 503.
func NewHandler(store Store, auth identitykit.Authenticator) *Handler {
	return &Handler{store: store, auth: auth, limits: DefaultLimits}
}

// Register mounts the routes.
func (h *Handler) Register(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	user.HandleFunc("GET /api/extension-storage/{extension}", h.handleKeys)
	user.HandleFunc("GET /api/extension-storage/{extension}/{key}", h.handleGet)
	user.HandleFunc("PUT /api/extension-storage/{extension}/{key}", h.handlePut)
	user.HandleFunc("DELETE /api/extension-storage/{extension}/{key}", h.handleDelete)
}

// ValidExtensionID reports whether id is a pack ID the API accepts.
func ValidExtensionID(id string) bool {
	return len(id) <= MaxExtensionIDLength && extensionIDPattern.MatchString(id)
}

// ValidKey reports whether key is a storage key the API accepts. "." and ".."
// are refused because URL resolution rewrites them before they reach a route.
func ValidKey(key string) bool { return keyPattern.MatchString(key) && key != "." && key != ".." }

func (h *Handler) owner(w http.ResponseWriter, r *http.Request) (string, bool) {
	if h == nil || h.store == nil || h.auth == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "extension storage unavailable")
		return "", false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return "", false
	}
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return "", false
	}
	if !ValidExtensionID(r.PathValue("extension")) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid extension id")
		return "", false
	}
	return p.ID, true
}

func (h *Handler) ownerAndKey(w http.ResponseWriter, r *http.Request) (string, string, bool) {
	pid, ok := h.owner(w, r)
	if !ok {
		return "", "", false
	}
	key := r.PathValue("key")
	if !ValidKey(key) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid key")
		return "", "", false
	}
	return pid, key, true
}

func (h *Handler) handleKeys(w http.ResponseWriter, r *http.Request) {
	pid, ok := h.owner(w, r)
	if !ok {
		return
	}
	keys, err := h.store.Keys(r.Context(), pid, r.PathValue("extension"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not list keys")
		return
	}
	if keys == nil {
		keys = []string{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, keysResponse{Keys: keys})
}

type keysResponse struct {
	Keys []string `json:"keys"`
}

func (h *Handler) handleGet(w http.ResponseWriter, r *http.Request) {
	pid, key, ok := h.ownerAndKey(w, r)
	if !ok {
		return
	}
	value, err := h.store.Get(r.Context(), pid, r.PathValue("extension"), key)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Add("Access-Control-Expose-Headers", "ETag")
	if errors.Is(err, ErrNotFound) {
		if r.URL.Query().Get("optional") == "true" {
			w.Header().Set("ETag", `"absent"`)
			httputil.WriteJSON(w, http.StatusOK, map[string]json.RawMessage{"value": nil})
			return
		}
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read value")
		return
	}
	w.Header().Set("ETag", extkit.AccountKVVersion(value))
	httputil.WriteJSON(w, http.StatusOK, map[string]json.RawMessage{"value": value})
}

func (h *Handler) handlePut(w http.ResponseWriter, r *http.Request) {
	pid, key, ok := h.ownerAndKey(w, r)
	if !ok {
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	if err != nil {
		// Only the cap is "too large"; a body cut off mid-read (the server's
		// read deadline, the client going away) is a bad request.
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "value too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "could not read body")
		return
	}
	var body struct {
		Value json.RawMessage `json:"value"`
	}
	if err := json.Unmarshal(raw, &body); err != nil || len(body.Value) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, `body must be {"value": <json>}`)
		return
	}
	if len(body.Value) > MaxValueBytes {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "value too large")
		return
	}
	limits := h.limits
	match, none := r.Header.Get("If-Match"), r.Header.Get("If-None-Match")
	if match == "*" || (none != "" && (none != "*" || match != "")) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid write precondition")
		return
	}
	limits.expectedVersion = match + none
	if match == `"absent"` {
		limits.expectedVersion = "*"
	}
	err = h.store.Put(r.Context(), pid, r.PathValue("extension"), key, body.Value, limits)
	switch {
	case errors.Is(err, ErrVersionChanged):
		httputil.WriteErr(w, http.StatusPreconditionFailed, "stored value changed")
		return
	case errors.Is(err, ErrKeyLimit):
		httputil.WriteErr(w, http.StatusConflict, "key limit reached")
		return
	case errors.Is(err, ErrAccountQuota):
		httputil.WriteErr(w, http.StatusConflict, "account storage full")
		return
	case errors.Is(err, ErrValueTooLarge):
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "value too large")
		return
	case errors.Is(err, ErrInvalidValue):
		httputil.WriteErr(w, http.StatusBadRequest, "value cannot be stored")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save value")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleDelete(w http.ResponseWriter, r *http.Request) {
	pid, key, ok := h.ownerAndKey(w, r)
	if !ok {
		return
	}
	if err := h.store.Delete(r.Context(), pid, r.PathValue("extension"), key); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not delete value")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

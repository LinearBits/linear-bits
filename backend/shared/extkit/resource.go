package extkit

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

var (
	// ErrNotFound indicates a requested record does not exist for this viewer.
	ErrNotFound = errors.New("extkit: record not found")
	// ErrBadInput indicates malformed payload or invalid query parameters.
	ErrBadInput = errors.New("extkit: invalid input")
	// ErrConflict indicates an optimistic concurrency check failed on update.
	ErrConflict = errors.New("extkit: record changed since last read")
)

var safeIDPattern = regexp.MustCompile(`^[A-Za-z0-9._:-]{1,128}$`)

func isValidRecordID(id string) bool {
	if id == "." || id == ".." {
		return false
	}
	return safeIDPattern.MatchString(id)
}

// ListParams controls pagination, filtering, search, and sort on ResourceStore.List.
type ListParams struct {
	ViewerID     string
	Query        string
	Sort         string
	SearchFields []string
	Filter       map[string]any
	Page         int
	Size         int
}

// ListPage matches @linearbits/sdk's EntityPage<R> JSON contract.
type ListPage[T any] struct {
	Items   []T  `json:"items"`
	Total   int  `json:"total"`
	Page    int  `json:"page"`
	Size    int  `json:"size"`
	HasMore bool `json:"hasMore"`
}

// ResourceStore persists viewer-scoped CRUD entities for RegisterResourceRoutes.
type ResourceStore[T any] interface {
	List(ctx context.Context, params ListParams) (ListPage[T], error)
	Get(ctx context.Context, viewerID, id string) (T, error)
	Create(ctx context.Context, viewerID string, payload json.RawMessage) (T, error)
	Update(ctx context.Context, viewerID, id string, payload json.RawMessage, expectedUpdatedAt string) (T, error)
	Delete(ctx context.Context, viewerID, id string) error
}

// RegisterResourceRoutes mounts REST CRUD endpoints at basePath (e.g.
// "/api/ext/my-module/items") matching @linearbits/sdk createRestEntityApi:
//
//	GET    <basePath>
//	POST   <basePath>
//	GET    <basePath>/{id}
//	PUT    <basePath>/{id}
//	DELETE <basePath>/{id}
func RegisterResourceRoutes[T any](
	mux *http.ServeMux,
	kit HandlerKit,
	basePath string,
	store ResourceStore[T],
) {
	base := strings.TrimRight(strings.TrimSpace(basePath), "/")
	if base == "" || store == nil || mux == nil {
		return
	}

	mux.HandleFunc("GET "+base, kit.ViewerRoute(func(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
		w.Header().Set("Cache-Control", "no-store")
		params, err := parseListParams(r, viewer.ID)
		if err != nil {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "bad_request", err.Error())
			return
		}
		page, err := store.List(r.Context(), params)
		if err != nil {
			writeResourceErr(w, r, err, "failed to load records")
			return
		}
		if page.Items == nil {
			page.Items = []T{}
		}
		httputil.WriteJSON(w, http.StatusOK, page)
	}))

	mux.HandleFunc("POST "+base, kit.ViewerRoute(func(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
		w.Header().Set("Cache-Control", "no-store")
		raw, err := httputil.DecodeJSON[json.RawMessage](w, r, httputil.DefaultMaxJSONBodyBytes)
		if err != nil {
			writeDecodeJSONErr(w, r, err)
			return
		}
		created, err := store.Create(r.Context(), viewer.ID, raw)
		if err != nil {
			writeResourceErr(w, r, err, "failed to create record")
			return
		}
		httputil.WriteJSON(w, http.StatusCreated, created)
	}))

	mux.HandleFunc("GET "+base+"/{id}", kit.ViewerRoute(func(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
		w.Header().Set("Cache-Control", "no-store")
		id := strings.TrimSpace(r.PathValue("id"))
		if !isValidRecordID(id) {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_id", "invalid record id")
			return
		}
		rec, err := store.Get(r.Context(), viewer.ID, id)
		if err != nil {
			writeResourceErr(w, r, err, "failed to load record")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, rec)
	}))

	mux.HandleFunc("PUT "+base+"/{id}", kit.ViewerRoute(func(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
		w.Header().Set("Cache-Control", "no-store")
		id := strings.TrimSpace(r.PathValue("id"))
		if !isValidRecordID(id) {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_id", "invalid record id")
			return
		}
		raw, err := httputil.DecodeJSON[json.RawMessage](w, r, httputil.DefaultMaxJSONBodyBytes)
		if err != nil {
			writeDecodeJSONErr(w, r, err)
			return
		}
		expected := strings.TrimSpace(r.Header.Get("If-Match"))
		if expected == "" {
			var probe struct {
				ExpectedUpdatedAt string `json:"expectedUpdatedAt"`
			}
			_ = json.Unmarshal(raw, &probe)
			expected = strings.TrimSpace(probe.ExpectedUpdatedAt)
		}
		updated, err := store.Update(r.Context(), viewer.ID, id, raw, expected)
		if err != nil {
			writeResourceErr(w, r, err, "failed to update record")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, updated)
	}))

	mux.HandleFunc("DELETE "+base+"/{id}", kit.ViewerRoute(func(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
		w.Header().Set("Cache-Control", "no-store")
		id := strings.TrimSpace(r.PathValue("id"))
		if !isValidRecordID(id) {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_id", "invalid record id")
			return
		}
		if err := store.Delete(r.Context(), viewer.ID, id); err != nil {
			writeResourceErr(w, r, err, "failed to delete record")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
}

func parseListParams(r *http.Request, viewerID string) (ListParams, error) {
	q := r.URL.Query()
	page := 1
	if raw := strings.TrimSpace(q.Get("page")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			page = parsed
		}
	}
	size := 25
	if raw := strings.TrimSpace(q.Get("size")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			size = min(parsed, 200)
		}
	}
	var searchFields []string
	if raw := strings.TrimSpace(q.Get("searchFields")); raw != "" {
		for _, part := range strings.Split(raw, ",") {
			if field := strings.TrimSpace(part); field != "" {
				searchFields = append(searchFields, field)
			}
		}
	}
	var filter map[string]any
	if raw := strings.TrimSpace(q.Get("filter")); raw != "" {
		if err := json.Unmarshal([]byte(raw), &filter); err != nil {
			return ListParams{}, errors.New("invalid filter json")
		}
	}
	return ListParams{
		ViewerID:     viewerID,
		Query:        strings.TrimSpace(q.Get("q")),
		Sort:         strings.TrimSpace(q.Get("sort")),
		SearchFields: searchFields,
		Filter:       filter,
		Page:         page,
		Size:         size,
	}, nil
}

func writeDecodeJSONErr(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, httputil.ErrRequestTooLarge) {
		httputil.WriteErrForRequest(w, r, http.StatusRequestEntityTooLarge, "payload_too_large", err.Error())
		return
	}
	httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "bad_request", err.Error())
}

func writeResourceErr(w http.ResponseWriter, r *http.Request, err error, publicMsg string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "record not found")
	case errors.Is(err, ErrBadInput):
		httputil.WriteClientErrForRequest(w, r, err, http.StatusBadRequest, "invalid input")
	case errors.Is(err, ErrConflict):
		httputil.WriteErrForRequest(w, r, http.StatusPreconditionFailed, "conflict", "record was modified; reload and try again")
	default:
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, publicMsg)
	}
}

func decodeObjectPayload(raw json.RawMessage) (map[string]any, error) {
	if len(raw) == 0 {
		return nil, fmt.Errorf("%w: expected JSON object", ErrBadInput)
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil || doc == nil {
		return nil, fmt.Errorf("%w: expected JSON object", ErrBadInput)
	}
	return doc, nil
}

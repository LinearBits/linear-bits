package learning

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(dst); err != nil {
		writeDecodeError(w, err)
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeDecodeError(w, err)
		return false
	}
	return true
}

func decodeOptional(w http.ResponseWriter, r *http.Request, dst any) bool {
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(dst); err != nil {
		if errors.Is(err, io.EOF) {
			return true
		}
		writeDecodeError(w, err)
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeDecodeError(w, err)
		return false
	}
	return true
}

func writeDecodeError(w http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		return
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
}

func requiredLearningID(w http.ResponseWriter, raw, field string) (string, bool) {
	id := strings.TrimSpace(raw)
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, field+" required")
		return "", false
	}
	// Path and query values arrive percent-decoded and may be invalid UTF-8,
	// which Postgres refuses as a text parameter: that was a 500, not a 400.
	if len(id) > maxLearningID || strings.ContainsRune(id, 0) || !utf8.ValidString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid "+field)
		return "", false
	}
	return id, true
}

func requiredLearningUUID(w http.ResponseWriter, raw, field string) (string, bool) {
	id, ok := requiredLearningID(w, raw, field)
	if !ok {
		return "", false
	}
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid "+field)
		return "", false
	}
	return id, true
}

func syncTimeTooFarAhead(value time.Time, now time.Time) bool {
	return !value.IsZero() && value.After(now.Add(maxSyncClockSkew))
}

func limitParam(r *http.Request) int {
	n, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || n <= 0 {
		return defaultLimit
	}
	if n > maxLimit {
		return maxLimit
	}
	return n
}

// getCap returns a GET row cap: optional ?limit= clamped to maxCap (the matching PUT push cap).
// A missing or invalid limit used to return maxCap (5000). Hub hydrate without
// ?limit= then pulled full 5k pages on every collection. Default to the client
// sync page (1500) when the caller omits the query.
func getCap(r *http.Request, maxCap int) int {
	n, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || n <= 0 {
		if maxCap > defaultSyncGetCap {
			return defaultSyncGetCap
		}
		return maxCap
	}
	if n > maxCap {
		return maxCap
	}
	return n
}

// replaceSetCap is getCap for collections whose PUT replaces the whole set and
// whose GET has no cursor. A default below the PUT cap would hand the client a
// truncated set that its next PUT then writes back, deleting the remainder.
func replaceSetCap(r *http.Request, maxCap int) int {
	if n, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && n > 0 && n < maxCap {
		return n
	}
	return maxCap
}

func pageLimit(r *http.Request, fallback int) int {
	n, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || n <= 0 {
		return fallback
	}
	if n > maxLimit {
		return maxLimit
	}
	return n
}

type collectionCursor struct {
	UpdatedAt time.Time `json:"updatedAt"`
	ItemID    string    `json:"itemId"`
	Variant   string    `json:"variant"`
}

func decodeCollectionCursor(raw string) (*collectionCursor, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	if len(raw) > 1024 {
		return nil, errors.New("cursor is too long")
	}
	payload, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(raw, "="))
	if err != nil {
		return nil, errors.New("invalid cursor")
	}
	var cursor collectionCursor
	if err := json.Unmarshal(payload, &cursor); err != nil || cursor.UpdatedAt.IsZero() || strings.TrimSpace(cursor.ItemID) == "" {
		return nil, errors.New("invalid cursor")
	}
	if len(cursor.ItemID) > maxLearningID || len(cursor.Variant) > maxLearningID ||
		strings.ContainsRune(cursor.ItemID, 0) || strings.ContainsRune(cursor.Variant, 0) {
		return nil, errors.New("invalid cursor")
	}
	cursor.UpdatedAt = cursor.UpdatedAt.UTC()
	return &cursor, nil
}

func encodeCollectionCursor(cursor collectionCursor) string {
	payload, err := json.Marshal(cursor)
	if err != nil {
		return ""
	}
	return base64.RawURLEncoding.EncodeToString(payload)
}

func stateCursorParams(w http.ResponseWriter, r *http.Request) (*statePageCursor, bool) {
	rawAt := strings.TrimSpace(r.URL.Query().Get("before"))
	rawID := strings.TrimSpace(r.URL.Query().Get("beforeId"))
	if rawAt == "" {
		if rawID != "" {
			httputil.WriteErr(w, http.StatusBadRequest, "beforeId requires before")
			return nil, false
		}
		return nil, true
	}
	parsed, err := time.Parse(time.RFC3339Nano, rawAt)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "before must be an RFC3339 timestamp")
		return nil, false
	}
	// A bare timestamp pages on updated_at < before, skipping every unread row
	// that shares the boundary stamp (one PUT stamps its whole batch alike).
	if rawID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "before requires beforeId")
		return nil, false
	}
	if len(rawID) > maxLearningID || strings.ContainsRune(rawID, 0) || !utf8.ValidString(rawID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid beforeId")
		return nil, false
	}
	return &statePageCursor{At: parsed.UTC(), ID: rawID}, true
}

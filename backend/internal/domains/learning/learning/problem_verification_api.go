package learning

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// Problem verification — the "reviewed and verified" badge on a catalog
// problem. The public mirror carries only which problems are verified and
// when; the reviewer, the note and the CAS version stay on the staff read.

var (
	errProblemVerificationConflict         = errors.New("verification changed since it was read; reload and try again")
	errProblemVerificationStoreUnavailable = errors.New("problem verification store unavailable")
	problemVerificationItemIDPattern       = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$`)
)

const (
	maxProblemVerificationBody = 4 << 10
	maxProblemVerificationNote = 500
)

type publicProblemVerification struct {
	ItemID     string `json:"itemId"`
	VerifiedAt string `json:"verifiedAt"`
}

type problemVerificationRecord struct {
	ItemID     string  `json:"itemId"`
	Verified   bool    `json:"verified"`
	Note       string  `json:"note"`
	VerifiedAt *string `json:"verifiedAt"`
	VerifiedBy *string `json:"verifiedBy"`
	Version    int64   `json:"version"`
	UpdatedAt  *string `json:"updatedAt"`
}

type problemVerificationRequest struct {
	Verified        *bool  `json:"verified"`
	Note            string `json:"note"`
	ExpectedVersion int64  `json:"expectedVersion"`
}

type problemVerificationStore interface {
	ListVerifiedProblems(context.Context) ([]publicProblemVerification, error)
	ProblemVerification(context.Context, string) (problemVerificationRecord, error)
	SaveProblemVerification(context.Context, string, problemVerificationRequest, memoryRoomAuditContext) (problemVerificationRecord, error)
}

func (h *Handler) registerProblemVerificationRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free())
	// Public, unauthenticated, proxy-cacheable: one id and date per verified
	// problem, read by every problem page and library row that draws a badge.
	free.HandleFunc("GET /api/problem-verifications", h.learnGated(h.handleListProblemVerifications))
	h.registerProblemVerificationConsoleRoutes(httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("forbidden")))
}

// The console half is declared staff-only where it is handed its router. It
// keeps the name mux because the client route contract test
// (web/src/platform/api/learningRouteContract.test.ts) reads these
// registrations by their `mux.HandleFunc(` spelling.
func (h *Handler) registerProblemVerificationConsoleRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/problems/{itemId}/verification", h.learnGated(h.handleGetProblemVerification))
	mux.HandleFunc("PUT /api/admin/problems/{itemId}/verification", h.learnGated(h.handlePutProblemVerification))
}

func (h *Handler) handleListProblemVerifications(w http.ResponseWriter, r *http.Request) {
	store, ok := storeOrUnavailable[problemVerificationStore](h, w, "problem verification unavailable")
	if !ok {
		return
	}
	rows, err := store.ListVerifiedProblems(r.Context())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "list problem verifications failed")
		return
	}
	// No per-viewer or entitlement-gated content, so a shared cache may serve
	// it for a minute. Browsers revalidate on each load (max-age=0) instead of
	// reusing their own copy; a shared cache can still answer a reload with the
	// pre-write list until its minute is up.
	w.Header().Set("Cache-Control", "public, max-age=0, s-maxage=60")
	httputil.WriteJSON(w, http.StatusOK, problemVerificationsResponse{Verifications: rows})
}

func problemVerificationItemID(w http.ResponseWriter, r *http.Request) (string, bool) {
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	if !problemVerificationItemIDPattern.MatchString(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid problem identifier")
		return "", false
	}
	return itemID, true
}

// Staff verification is an admin-tier control (the platform owner and admins
// with the content grant), like the other in-page controls; legacy editor and
// support roles keep their console reach but not these.
func (h *Handler) handleGetProblemVerification(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.contentViewer(w, r)
	if !ok {
		return
	}
	if !actor.IsAdminTier() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	itemID, ok := problemVerificationItemID(w, r)
	if !ok {
		return
	}
	store, ok := storeOrUnavailable[problemVerificationStore](h, w, "problem verification unavailable")
	if !ok {
		return
	}
	record, err := store.ProblemVerification(r.Context(), itemID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "read problem verification failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, record)
}

func (h *Handler) handlePutProblemVerification(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memoryRoomAdmin(w, r)
	if !ok {
		return
	}
	if !actor.IsAdminTier() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	itemID, ok := problemVerificationItemID(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxProblemVerificationBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body problemVerificationRequest
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid problem verification payload")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid problem verification payload")
		return
	}
	body.Note = strings.TrimSpace(pgtext.Text(body.Note))
	switch {
	case body.Verified == nil:
		httputil.WriteErr(w, http.StatusBadRequest, "verified is required")
		return
	case utf8.RuneCountInString(body.Note) > maxProblemVerificationNote:
		httputil.WriteErr(w, http.StatusBadRequest, "note must be at most 500 characters")
		return
	case body.ExpectedVersion < 0:
		httputil.WriteErr(w, http.StatusBadRequest, "expectedVersion must be >= 0")
		return
	}
	store, ok := storeOrUnavailable[problemVerificationStore](h, w, "problem verification unavailable")
	if !ok {
		return
	}
	record, err := store.SaveProblemVerification(r.Context(), itemID, body, memoryRoomAuditContextFor(actor, r))
	if errors.Is(err, errProblemVerificationConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save problem verification failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, record)
}

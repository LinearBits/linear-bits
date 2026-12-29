package profile

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// TermsRecorder is the store slice the terms endpoint and the checkout
// webhook share. *Repository satisfies it.
type TermsRecorder interface {
	RecordTermsAcceptance(ctx context.Context, profileID, surface string) (TermsAcceptance, error)
}

// WithTermsRecorder wires the terms store. Nil answers 503 on the endpoint.
func WithTermsRecorder(t TermsRecorder) HandlerOption {
	return func(h *Handler) { h.terms = t }
}

func (h *Handler) registerTermsRoutes(mux httproute.Router) {
	user := httproute.With(mux, httproute.Free(), httproute.Access(httproute.User))
	user.HandleFunc("POST /api/profile/terms-acceptance", h.handleTermsAcceptance)
}

// handleTermsAcceptance records that the signed-in member accepted the
// current terms. Password sign-up records its own; this is for OAuth and
// phone sign-ins, guest upgrades, and the re-prompt after a terms revision.
func (h *Handler) handleTermsAcceptance(w http.ResponseWriter, r *http.Request) {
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
	if h.terms == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "terms acceptance unavailable")
		return
	}
	var body struct {
		Surface string `json:"surface"`
		Accept  *bool  `json:"accept"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<10)
	// No body at all means "defaults", so a bare POST works.
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		writeBodyDecodeError(w, err, "invalid json")
		return
	}
	if body.Accept != nil && !*body.Accept {
		httputil.WriteErr(w, http.StatusBadRequest, "accept must be true")
		return
	}
	surface := strings.TrimSpace(body.Surface)
	if surface == "" {
		surface = TermsSurfaceProfile
	}
	// signup and checkout are recorded by the server where they happen (the
	// password sign-up, the checkout webhook); a client claiming either would
	// corrupt the trail those rows are evidence for.
	if surface != TermsSurfaceProfile && surface != TermsSurfaceOnboarding {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown surface")
		return
	}
	acceptance, err := h.terms.RecordTermsAcceptance(ctx, p.ID, surface)
	if errors.Is(err, ErrInvalidTermsSurface) {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown surface")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not record acceptance", "profile_id", p.ID)
		return
	}
	if inv, ok := h.auth.(interface{ InvalidateAuthCache(string) }); ok {
		inv.InvalidateAuthCache(p.ID)
	}
	httputil.WriteJSON(w, http.StatusOK, acceptance)
}

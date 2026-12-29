package feedback

import (
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Attached viewport captures.
//
// The bytes live in their own table (migration 197) and leave over their own
// endpoint, never inline in a JSON payload. Two reasons, both practical: a
// base64 image in a list response would multiply the admin inbox's transfer
// size by a hundred for a value the grid does not render, and an image served
// as an image can be put in an <img src> and cached, which is what both the
// triage desk and the reporter's own ticket view actually want.
//
//	GET /api/admin/feedback/{id}/screenshot  operator — any report
//	GET /api/feedback/{id}/screenshot        reporter — their own report only
//
// Neither route is behind the feedback feature flag. The flag gates *capture*;
// turning it off must not blind triage to the pictures already collected.

func (h *Handler) registerScreenshotRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	httproute.With(mux, httproute.Access(httproute.User)).HandleFunc("GET /api/feedback/{id}/screenshot", h.handleReporterScreenshot)
	admin.HandleFunc("GET /api/admin/feedback/{id}/screenshot", h.handleAdminScreenshot)
}

// handleAdminScreenshot serves any report's capture to an operator. The gate is
// adminProfile — the same admin-or-support boundary every other
// /api/admin/feedback route goes through, because the picture can contain more
// of the reporter's screen than the report's text ever does.
func (h *Handler) handleAdminScreenshot(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	h.serveScreenshot(w, r, nil)
}

// handleReporterScreenshot serves a reporter their own capture and nothing else.
func (h *Handler) handleReporterScreenshot(w http.ResponseWriter, r *http.Request) {
	p := h.reporter(r)
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	h.serveScreenshot(w, r, &p.ID)
}

// serveScreenshot streams one stored capture. A non-nil ownerID restricts the
// read to that profile's own report; nil is the operator path, already gated.
func (h *Handler) serveScreenshot(w http.ResponseWriter, r *http.Request, ownerID *string) {
	if h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feedback is temporarily unavailable")
		return
	}
	item, err := h.repo.Get(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Ownership is answered with 404, not 403: a 403 confirms that a report with
	// this id exists and belongs to somebody else, which is itself a leak. Same
	// rule as handleReporterReply.
	if item == nil || (ownerID != nil && (item.ProfileID == nil || *item.ProfileID != *ownerID)) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}

	mime, data, err := h.repo.Screenshot(r.Context(), item.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if mime == "" || len(data) == 0 {
		httputil.WriteErr(w, http.StatusNotFound, "no screenshot for this report")
		return
	}

	head := w.Header()
	head.Set("Content-Type", mime)
	head.Set("Content-Length", strconv.Itoa(len(data)))
	// A capture shows whatever the reporter had on screen. `private` would keep it
	// out of shared caches but still let the operator's browser write it to disk,
	// where it outlives any max-age — fifty triaged reports become fifty pictures
	// of customers' screens sitting in a laptop's cache with no session in front
	// of them. Re-fetching a few hundred KB is the cheaper trade.
	head.Set("Cache-Control", "no-store")
	// The stored mime was verified against the bytes' magic number at submission
	// time, so nosniff here is a promise we can actually keep — and it is what
	// stops a payload that slipped through from being re-interpreted as script.
	head.Set("X-Content-Type-Options", "nosniff")
	head.Set("Content-Disposition", `inline; filename="`+screenshotFilename(item.Reference, mime)+`"`)
	w.WriteHeader(http.StatusOK)
	//nolint:gosec // G705: binary image bytes with magic-number-verified Content-Type and nosniff.
	if _, err := w.Write(data); err != nil {
		// The status line is already sent; there is nothing left to tell the
		// client. Log it so a pattern of truncated reads is visible.
		slog.WarnContext(r.Context(), "feedback: screenshot write failed",
			"reference", item.Reference, "error", err)
	}
}

// screenshotFilename names the download after the reference the reporter and the
// operator already quote at each other ("FB-7K2QMX.webp").
//
// The reference is scrubbed rather than trusted: it is interpolated into a
// response header, where a quote or a CR would be header injection. It is
// generated from a fixed alphabet today, so the filter is a no-op — which is
// exactly when it is cheapest to install and easiest to forget.
func screenshotFilename(reference, mime string) string {
	name := strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9':
			return r
		case r == '-', r == '_':
			return r
		}
		return -1
	}, reference)
	if name == "" {
		name = "feedback"
	}
	return clip(name, 64) + screenshotExtension(mime)
}

func screenshotExtension(mime string) string {
	switch mime {
	case "image/png":
		return ".png"
	case "image/jpeg":
		return ".jpg"
	default:
		return ".webp"
	}
}

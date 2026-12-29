// Package voiceclone serves local-first voice profile and dubbing workflows.
package voiceclone

import (
	"context"
	"errors"
	"mime"
	"net/http"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// maxProfilesPerOwner bounds stored voice samples per account; uploads are
// unmetered otherwise and each one keeps a 15 MiB sample plus a model artifact.
const maxProfilesPerOwner = 5

// voiceConsentVersion names the consent statement a client shows before a
// sample upload: the voice is the uploader's own or its speaker gave
// permission, and a voice model may be built from it and kept until the
// profile is deleted. Bump it when that wording changes; each profile keeps the
// version and time its uploader agreed to.
const voiceConsentVersion = "2026-11-03"

type Handler struct {
	repo      Store
	auth      identitykit.Authenticator
	ml        VoiceML
	storage   *Storage
	processor *backgroundProcessor

	profileLocksMu sync.Mutex
	profileLocks   map[string]*profileLockEntry
}

// profileLockEntry is one profile's lock and the number of callers holding or
// waiting on it; the entry leaves the map when that reaches zero.
type profileLockEntry struct {
	sync.RWMutex
	refs int
}

func NewHandler(repo Store, auth identitykit.Authenticator, ml VoiceML, storage *Storage) *Handler {
	return NewHandlerWithContext(context.Background(), repo, auth, ml, storage)
}

func NewHandlerWithContext(
	ctx context.Context,
	repo Store,
	auth identitykit.Authenticator,
	ml VoiceML,
	storage *Storage,
) *Handler {
	h := &Handler{
		repo: repo, auth: auth, ml: ml, storage: storage, processor: newBackgroundProcessor(ctx),
	}
	if _, ok := repo.(orphanProfileLister); ok && storage != nil && storage.dedicated {
		safe.Go(h.processor.ctx, "voiceclone.orphan_sweeps", func(ctx context.Context) {
			runOrphanSweeps(ctx, repo, storage)
		})
	}
	return h
}

func (h *Handler) Register(mux httproute.Router) {
	guest := httproute.With(mux, httproute.Access(httproute.Guest))
	guest.HandleFunc("GET /api/voice/profiles", h.handleListProfiles)
	// A voice sample and a job source are multipart uploads far above the
	// default body cap, read on the upload budget. The handlers apply the same
	// ceilings themselves; the caps declared here only stay out of their way.
	httproute.With(mux, httproute.Access(httproute.User), httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody(maxSampleBytes+multipartHeadroom)).
		HandleFunc("POST /api/voice/profiles", h.handleCreateProfile)
	guest.HandleFunc("GET /api/voice/profiles/{id}/audio", h.handleProfileSample)
	guest.HandleFunc("GET /api/voice/profiles/{id}", h.handleGetProfile)
	guest.HandleFunc("DELETE /api/voice/profiles/{id}", h.handleDeleteProfile)
	httproute.With(mux, httproute.Access(httproute.User), httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody(maxSourceAudioBytes+multipartHeadroom)).
		HandleFunc("POST /api/voice/jobs", h.handleCreateJob)
	guest.HandleFunc("GET /api/voice/jobs/{id}/audio", h.handleJobAudio)
	guest.HandleFunc("GET /api/voice/jobs/{id}", h.handleGetJob)
}

func (h *Handler) Close() {
	if h != nil {
		h.processor.Close()
	}
}

type profileResponse struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Status     string `json:"status"`
	DurationMS *int   `json:"durationMs,omitempty"`
	SampleMIME string `json:"sampleMime,omitempty"`
	Error      string `json:"error,omitempty"`
	SampleURL  string `json:"sampleUrl"`
	CreatedAt  string `json:"createdAt"`
	UpdatedAt  string `json:"updatedAt"`
}

type jobResponse struct {
	ID         string `json:"id"`
	ProfileID  string `json:"profileId"`
	Mode       string `json:"mode"`
	Status     string `json:"status"`
	Error      string `json:"error,omitempty"`
	OutputMIME string `json:"outputMime,omitempty"`
	AudioURL   string `json:"audioUrl,omitempty"`
	CreatedAt  string `json:"createdAt"`
	UpdatedAt  string `json:"updatedAt"`
}

func toProfileResponse(value VoiceProfile) profileResponse {
	return profileResponse{
		ID:         value.ID,
		Name:       value.Name,
		Status:     value.Status,
		DurationMS: value.DurationMS,
		SampleMIME: value.SampleMIME,
		Error:      value.Error,
		SampleURL:  "/api/voice/profiles/" + value.ID + "/audio",
		CreatedAt:  value.CreatedAt.UTC().Format("2006-01-02T15:04:05.999999999Z07:00"),
		UpdatedAt:  value.UpdatedAt.UTC().Format("2006-01-02T15:04:05.999999999Z07:00"),
	}
}

func toJobResponse(value VoiceJob) jobResponse {
	response := jobResponse{
		ID:         value.ID,
		ProfileID:  value.ProfileID,
		Mode:       value.Mode,
		Status:     value.Status,
		Error:      value.Error,
		OutputMIME: value.OutputMIME,
		CreatedAt:  value.CreatedAt.UTC().Format("2006-01-02T15:04:05.999999999Z07:00"),
		UpdatedAt:  value.UpdatedAt.UTC().Format("2006-01-02T15:04:05.999999999Z07:00"),
	}
	if value.Status == "succeeded" && value.OutputPath != "" {
		response.AudioURL = "/api/voice/jobs/" + value.ID + "/audio"
	}
	return response
}

func (h *Handler) caller(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "sessions unavailable")
		return nil, false
	}
	caller, code, message := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, message)
		return nil, false
	}
	if caller == nil || strings.TrimSpace(caller.ID) == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "missing session")
		return nil, false
	}
	return caller, true
}

// blockImpersonationMedia refuses biometric audio downloads while an admin is
// impersonating — ProfileFromRequest only blocks non-GET mutations.
func (h *Handler) blockImpersonationMedia(w http.ResponseWriter, r *http.Request) bool {
	type impersonationChecker interface {
		IsImpersonating(ctx context.Context) bool
	}
	checker, ok := h.auth.(impersonationChecker)
	if !ok || !checker.IsImpersonating(r.Context()) {
		return false
	}
	httputil.WriteErr(w, http.StatusForbidden, "media unavailable while impersonating")
	return true
}

// uploader gates the two endpoints that accept the API's largest bodies and
// write them to disk. An anonymous guest can mint a fresh session at will, so
// letting one upload means unbounded disk and model time per visitor.
func (h *Handler) uploader(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	caller, ok := h.caller(w, r)
	if !ok {
		return nil, false
	}
	if caller.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	return caller, true
}

// processingFailure is the terminal error recorded when bookkeeping (not the
// model) fails: the context error when processing was canceled, otherwise a
// generic message so database error text never reaches the client.
func processingFailure(ctx context.Context) error {
	if ctxErr := ctx.Err(); ctxErr != nil {
		return ctxErr
	}
	return publicWorkerMessage("Voice processing failed")
}

func (h *Handler) serveAudio(
	w http.ResponseWriter,
	r *http.Request,
	path, contentType, filename string,
	download bool,
) {
	file, info, err := h.storage.Open(path)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusNotFound, "audio not found")
		return
	}
	defer file.Close()
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	disposition := "inline"
	if download {
		disposition = "attachment"
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", mime.FormatMediaType(disposition, map[string]string{"filename": filename}))
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeContent(w, r, info.Name(), info.ModTime(), file)
}

// profileLock returns id's own lock and a release func. Defer release before
// locking so it runs after the unlock. Locks are per profile: hashed stripes
// let another account's half-hour dub make an unrelated delete answer 409.
func (h *Handler) profileLock(id string) (*sync.RWMutex, func()) {
	// Routes pass the id as the caller spelled it, the worker as Postgres
	// returns it; both must meet on one lock.
	if uid, err := parseID(id); err == nil {
		id = uid.String()
	}
	h.profileLocksMu.Lock()
	defer h.profileLocksMu.Unlock()
	if h.profileLocks == nil {
		h.profileLocks = map[string]*profileLockEntry{}
	}
	entry := h.profileLocks[id]
	if entry == nil {
		entry = &profileLockEntry{}
		h.profileLocks[id] = entry
	}
	entry.refs++
	return &entry.RWMutex, func() {
		h.profileLocksMu.Lock()
		defer h.profileLocksMu.Unlock()
		entry.refs--
		if entry.refs == 0 {
			delete(h.profileLocks, id)
		}
	}
}

func (h *Handler) writeLookupError(w http.ResponseWriter, err error) {
	if errors.Is(err, ErrInvalidID) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
}

func publicWorkerError(err error) string {
	if errors.Is(err, ErrModelNotReady) {
		return "Voice model not ready"
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return "Voice processing took too long. Try again."
	}
	if errors.Is(err, context.Canceled) {
		return "Voice processing was interrupted. Try again."
	}
	message := strings.Join(strings.Fields(strings.TrimSpace(err.Error())), " ")
	if message == "" {
		message = "Voice generation failed"
	}
	runes := []rune(message)
	if len(runes) > 1_000 {
		message = string(runes[:1_000])
	}
	return message
}

type publicWorkerMessage string

func (message publicWorkerMessage) Error() string {
	return string(message)
}

func safeOutputMIME(raw string) string {
	mediaType, _, err := mime.ParseMediaType(strings.TrimSpace(raw))
	if err != nil {
		return "audio/wav"
	}
	switch strings.ToLower(mediaType) {
	case "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/webm", "audio/ogg":
		return strings.ToLower(mediaType)
	default:
		return "audio/wav"
	}
}

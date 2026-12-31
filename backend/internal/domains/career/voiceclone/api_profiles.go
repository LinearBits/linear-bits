package voiceclone

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

type profileListResponse struct {
	Profiles []profileResponse `json:"profiles"`
}

func (h *Handler) handleListProfiles(w http.ResponseWriter, r *http.Request) {
	caller, ok := h.caller(w, r)
	if !ok {
		return
	}
	profiles, err := h.repo.ListProfiles(r.Context(), caller.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	response := make([]profileResponse, len(profiles))
	for i := range profiles {
		response[i] = toProfileResponse(profiles[i])
	}
	httputil.WriteJSON(w, http.StatusOK, profileListResponse{Profiles: response})
}

func (h *Handler) handleGetProfile(w http.ResponseWriter, r *http.Request) {
	caller, ok := h.caller(w, r)
	if !ok {
		return
	}
	value, err := h.repo.GetProfile(r.Context(), r.PathValue("id"), caller.ID)
	if err != nil {
		h.writeLookupError(w, err)
		return
	}
	if value == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, toProfileResponse(*value))
}

type profileUpload struct {
	Name       string
	Kind       audioType
	Data       []byte
	DurationMS int
}

func validateAudioUpload(
	ctx context.Context,
	w http.ResponseWriter,
	data []byte,
	kind audioType,
	requireDuration bool,
	fallbackDurationMS int,
) (int, bool) {
	var (
		duration int
		err      error
	)
	if kind.MIME == "audio/wav" {
		duration, err = wavDurationMS(data)
	} else {
		// Detect a readable stream first. Browser WebM/M4A often omit or under-report
		// duration (MediaRecorder cluster timestamps), so fall back to the client clock.
		duration, err = probeNonWAVAudio(ctx, data, kind, false)
	}
	if err != nil {
		if errors.Is(err, errFFprobeUnavailable) {
			slog.WarnContext(ctx,
				"voiceclone: audio validation failed",
				"mime", kind.MIME,
				"bytes", len(data),
				"fallback_ms", fallbackDurationMS,
				"error", err,
			)
			httputil.WriteErr(
				w,
				http.StatusServiceUnavailable,
				"Audio validation is unavailable because ffprobe is not installed",
			)
			return 0, false
		}
		// Browser MediaRecorder blobs sometimes fail ffprobe even when the container
		// magic is valid; trust a client clock duration that is already in range.
		if requireDuration && validSampleDuration(fallbackDurationMS) && trustClientDurationMIME(kind.MIME) {
			slog.WarnContext(ctx,
				"voiceclone: accepting sample via client duration after probe failure",
				"mime", kind.MIME,
				"bytes", len(data),
				"fallback_ms", fallbackDurationMS,
				"error", err,
			)
			return fallbackDurationMS, true
		}
		slog.WarnContext(ctx,
			"voiceclone: audio validation failed",
			"mime", kind.MIME,
			"bytes", len(data),
			"fallback_ms", fallbackDurationMS,
			"error", err,
		)
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "Audio file does not contain a readable audio stream")
		return 0, false
	}
	if !requireDuration {
		return duration, true
	}
	if duration < minSampleDurationMS && kind.MIME != "audio/wav" {
		// MediaRecorder containers can omit or under-report duration; decoding
		// measures the audio itself. A too-long probe cannot be an under-report.
		if estimated, estimateErr := estimateAudioDurationMS(ctx, data, kind); estimateErr == nil {
			duration = estimated
		}
	}
	if duration <= 0 {
		// Only audio the server could not measure falls back to the client
		// clock; a measured duration outside 6–30 s is final.
		if fallbackDurationMS > 0 {
			slog.InfoContext(ctx,
				"voiceclone: using client sample duration",
				"mime", kind.MIME,
				"fallback_ms", fallbackDurationMS,
			)
			return fallbackDurationMS, true
		}
		slog.WarnContext(ctx,
			"voiceclone: sample duration unavailable",
			"mime", kind.MIME,
			"bytes", len(data),
			"fallback_ms", fallbackDurationMS,
		)
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "Audio file duration could not be determined")
		return 0, false
	}
	return duration, true
}

func trustClientDurationMIME(mimeType string) bool {
	switch mimeType {
	case "audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg":
		return true
	default:
		return false
	}
}

func parseFormDurationMS(raw string) int {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return 0
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value <= 0 {
		return 0
	}
	return value
}

func parseProfileUpload(w http.ResponseWriter, r *http.Request) (*profileUpload, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxSampleBytes+multipartHeadroom)
	//nolint:gosec // G120: r.Body is bounded by http.MaxBytesReader above.
	if err := r.ParseMultipartForm(256 << 10); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "voice samples must be 15 MiB or smaller")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid multipart form")
		}
		return nil, false
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll() //nolint:errcheck
	}
	// A voice sample is biometric data: no clone without an explicit consent to
	// the current statement, which the profile then records.
	if r.FormValue("consent") != "true" || r.FormValue("consentVersion") != voiceConsentVersion {
		httputil.WriteErr(
			w,
			http.StatusBadRequest,
			"consent to voice cloning is required (consent=true, consentVersion="+voiceConsentVersion+")",
		)
		return nil, false
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "missing file field")
		return nil, false
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxSampleBytes+1))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "could not read voice sample")
		return nil, false
	}
	if int64(len(data)) > maxSampleBytes {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "voice samples must be 15 MiB or smaller")
		return nil, false
	}
	declared := ""
	if header != nil {
		declared = header.Header.Get("Content-Type")
	}
	kind, err := normalizeAudio(data, declared)
	if err != nil {
		httputil.WriteErr(w, http.StatusUnsupportedMediaType, err.Error())
		return nil, false
	}
	duration, ok := validateAudioUpload(r.Context(), w, data, kind, true, parseFormDurationMS(r.FormValue("durationMs")))
	if !ok {
		return nil, false
	}
	if !validSampleDuration(duration) {
		httputil.WriteErr(w, http.StatusUnprocessableEntity, "Voice sample must be between 6 and 30 seconds")
		return nil, false
	}
	name := strings.TrimSpace(pgtext.Text(r.FormValue("name")))
	if name == "" {
		name = "My voice"
	}
	if len([]rune(name)) > maxProfileNameRunes {
		httputil.WriteErr(w, http.StatusBadRequest, "voice profile name must be 120 characters or fewer")
		return nil, false
	}
	return &profileUpload{Name: name, Kind: kind, Data: data, DurationMS: duration}, true
}

func (h *Handler) handleCreateProfile(w http.ResponseWriter, r *http.Request) {
	caller, ok := h.uploader(w, r)
	if !ok {
		return
	}
	if h.ml == nil {
		httputil.WriteErr(w, http.StatusGone, "Local voice cloning was retired")
		return
	}
	// Quota is checked before the body is read: the point is to not spend 15 MiB
	// of transfer and a disk write on an upload that is going to be rejected.
	// This read is advisory (concurrent uploads can all pass it); CreateProfile
	// enforces the cap atomically.
	existing, err := h.repo.ListProfiles(r.Context(), caller.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if len(existing) >= maxProfilesPerOwner {
		httputil.WriteErr(w, http.StatusTooManyRequests, "voice profile limit reached")
		return
	}
	upload, ok := parseProfileUpload(w, r)
	if !ok {
		return
	}
	files, err := h.storage.SaveProfileSample(upload.Kind, upload.Data)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not store voice sample")
		return
	}
	value, err := h.repo.CreateProfile(
		r.Context(), caller.ID, upload.Name, files.SamplePath, upload.Kind.MIME, voiceConsentVersion,
	)
	if err != nil {
		if cleanupErr := h.storage.DeleteProfile(files.SamplePath); cleanupErr != nil {
			slog.ErrorContext(r.Context(), "voiceclone: clean rejected profile sample", "error", cleanupErr)
		}
		// The check above is only a shortcut that spares the upload; this is the
		// one that holds when a burst of uploads all passed it together.
		if errors.Is(err, ErrTooManyProfiles) {
			httputil.WriteErr(w, http.StatusTooManyRequests, "voice profile limit reached")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create voice profile")
		return
	}
	if !h.processor.submit(
		func(ctx context.Context) {
			h.runClone(ctx, caller.ID, value.ID, files.ArtifactDir, upload.DurationMS)
		},
		func(ctx context.Context, _ any) {
			h.failProfile(ctx, value.ID, caller.ID, errors.New("voice processing failed unexpectedly"))
		},
	) {
		message := "Voice processing is busy. Try again shortly."
		// failProfile detaches from r.Context(): a pending profile cannot be
		// deleted, so a canceled request must not leave it stuck there.
		h.failProfile(r.Context(), value.ID, caller.ID, publicWorkerMessage(message))
		w.Header().Set("Retry-After", "10")
		httputil.WriteErr(w, http.StatusServiceUnavailable, message)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, toProfileResponse(*value))
}

func (h *Handler) runClone(
	ctx context.Context,
	ownerKey, profileID, artifactDir string,
	localDurationMS int,
) {
	lock, release := h.profileLock(profileID)
	defer release()
	lock.RLock()
	defer lock.RUnlock()

	value, err := h.repo.GetProfile(ctx, profileID, ownerKey)
	if err != nil {
		// A profile left pending cannot be deleted (handleDeleteProfile answers
		// 409), so any reload failure must reach a terminal state.
		slog.ErrorContext(ctx, "voiceclone: reload pending profile", "profile_id", profileID, "error", err)
		h.failProfile(ctx, profileID, ownerKey, processingFailure(ctx))
		return
	}
	if value == nil {
		return
	}
	if h.ml == nil {
		h.failProfile(ctx, profileID, ownerKey, ErrModelNotReady)
		return
	}
	result, err := h.ml.Clone(ctx, CloneRequest{
		ProfileID: profileID, SamplePath: value.SamplePath, ArtifactDir: artifactDir,
	})
	if err != nil {
		h.failProfile(ctx, profileID, ownerKey, err)
		return
	}
	// The model measured the audio it cloned; the upload's value may be the
	// client's clock.
	duration := result.DurationMS
	if duration <= 0 {
		duration = localDurationMS
	}
	if !validSampleDuration(duration) {
		h.failProfile(ctx, profileID, ownerKey, publicWorkerMessage("Voice sample must be between 6 and 30 seconds"))
		return
	}
	artifactPath, err := h.storage.ResolveArtifactPath(value.SamplePath, result.ArtifactPath, artifactDir)
	if err != nil {
		slog.ErrorContext(ctx, "voiceclone: resolve profile artifact", "profile_id", profileID, "error", err)
		h.failProfile(ctx, profileID, ownerKey, publicWorkerMessage("Voice model did not produce a valid artifact"))
		return
	}
	if err := h.storage.VerifyArtifact(artifactPath); err != nil {
		slog.ErrorContext(ctx, "voiceclone: verify profile artifact", "profile_id", profileID, "error", err)
		h.failProfile(ctx, profileID, ownerKey, publicWorkerMessage("Voice model did not produce a valid artifact"))
		return
	}
	if _, err := h.repo.MarkProfileReady(ctx, profileID, ownerKey, artifactPath, duration); err != nil {
		slog.ErrorContext(ctx, "voiceclone: mark profile ready", "profile_id", profileID, "error", err)
		h.failProfile(ctx, profileID, ownerKey, processingFailure(ctx))
	}
}

func (h *Handler) failProfile(_ context.Context, profileID, ownerKey string, err error) {
	updateCtx, cancel := terminalUpdateContext()
	defer cancel()

	message := publicWorkerError(err)
	if _, updateErr := h.repo.MarkProfileFailed(updateCtx, profileID, ownerKey, message); updateErr != nil {
		slog.Error("voiceclone: mark profile failed", "profile_id", profileID, "error", updateErr)
	}
}

func (h *Handler) handleDeleteProfile(w http.ResponseWriter, r *http.Request) {
	caller, ok := h.caller(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := parseID(id); err != nil {
		h.writeLookupError(w, err)
		return
	}
	lock, release := h.profileLock(id)
	defer release()
	if !lock.TryLock() {
		httputil.WriteErr(w, http.StatusConflict, "Voice profile has active work")
		return
	}
	defer lock.Unlock()

	value, err := h.repo.GetProfile(r.Context(), id, caller.ID)
	if err != nil {
		h.writeLookupError(w, err)
		return
	}
	if value == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if value.Status == "pending" {
		httputil.WriteErr(w, http.StatusConflict, "Voice profile has active work")
		return
	}
	active, err := h.repo.CountActiveJobsForProfile(r.Context(), id, caller.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if active > 0 {
		httputil.WriteErr(w, http.StatusConflict, "Voice profile has active work")
		return
	}
	var (
		samplePath string
		deleted    bool
	)
	if deleter, ok := h.repo.(profileDeleterReturningPath); ok {
		samplePath, deleted, err = deleter.DeleteProfileReturningSamplePath(r.Context(), id, caller.ID)
	} else {
		samplePath = value.SamplePath
		deleted, err = h.repo.DeleteProfile(r.Context(), id, caller.ID)
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err := h.storage.DeleteProfile(samplePath); err != nil {
		slog.ErrorContext(r.Context(), "voiceclone: orphaned profile files after delete", "profile_id", id, "sample_path", samplePath, "error", err)
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleProfileSample(w http.ResponseWriter, r *http.Request) {
	if h.blockImpersonationMedia(w, r) {
		return
	}
	caller, ok := h.caller(w, r)
	if !ok {
		return
	}
	value, err := h.repo.GetProfile(r.Context(), r.PathValue("id"), caller.ID)
	if err != nil {
		h.writeLookupError(w, err)
		return
	}
	if value == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.serveAudio(w, r, value.SamplePath, value.SampleMIME, "voice-sample"+filepath.Ext(value.SamplePath), false)
}

package voiceclone

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

type createJobInput struct {
	ProfileID string
	Mode      string
	Text      string
	Kind      *audioType
	Audio     []byte
}

func parseCreateJob(w http.ResponseWriter, r *http.Request) (*createJobInput, bool) {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid content type")
		return nil, false
	}
	input := &createJobInput{}
	switch mediaType {
	case "application/json":
		r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
		var body struct {
			ProfileID string `json:"profileId"`
			Mode      string `json:"mode"`
			Text      string `json:"text"`
		}
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&body); err != nil {
			httputil.WriteDecodeErr(w, err, "invalid json", "the text is too long for one voice job; split it")
			return nil, false
		}
		if err := decoder.Decode(&struct{}{}); err != io.EOF {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
			return nil, false
		}
		input.ProfileID, input.Mode, input.Text = body.ProfileID, body.Mode, body.Text
	case "multipart/form-data":
		r.Body = http.MaxBytesReader(w, r.Body, maxSourceAudioBytes+multipartHeadroom)
		//nolint:gosec // G120: r.Body is bounded by http.MaxBytesReader above.
		if err := r.ParseMultipartForm(256 << 10); err != nil {
			var maxErr *http.MaxBytesError
			if errors.As(err, &maxErr) {
				httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "source audio must be 50 MiB or smaller")
			} else {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid multipart form")
			}
			return nil, false
		}
		if r.MultipartForm != nil {
			defer r.MultipartForm.RemoveAll() //nolint:errcheck
		}
		input.ProfileID = r.FormValue("profileId")
		input.Mode = r.FormValue("mode")
		input.Text = r.FormValue("text")
		if strings.EqualFold(strings.TrimSpace(input.Mode), "audio") {
			file, header, err := r.FormFile("sourceAudio")
			if err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, "sourceAudio is required for audio mode")
				return nil, false
			}
			defer file.Close()
			input.Audio, err = io.ReadAll(io.LimitReader(file, maxSourceAudioBytes+1))
			if err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, "could not read source audio")
				return nil, false
			}
			if int64(len(input.Audio)) > maxSourceAudioBytes {
				httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "source audio must be 50 MiB or smaller")
				return nil, false
			}
			declared := ""
			if header != nil {
				declared = header.Header.Get("Content-Type")
			}
			kind, err := normalizeAudio(input.Audio, declared)
			if err != nil {
				httputil.WriteErr(w, http.StatusUnsupportedMediaType, err.Error())
				return nil, false
			}
			if _, ok := validateAudioUpload(r.Context(), w, input.Audio, kind, false, 0); !ok {
				return nil, false
			}
			input.Kind = &kind
		} else if len(r.MultipartForm.File["sourceAudio"]) > 0 {
			httputil.WriteErr(w, http.StatusBadRequest, "sourceAudio is only accepted in audio mode")
			return nil, false
		}
	default:
		httputil.WriteErr(w, http.StatusUnsupportedMediaType, "use application/json or multipart/form-data")
		return nil, false
	}

	input.ProfileID = strings.TrimSpace(input.ProfileID)
	input.Mode = strings.ToLower(strings.TrimSpace(input.Mode))
	input.Text = strings.TrimSpace(pgtext.Text(input.Text))
	if input.Mode == "" {
		input.Mode = "text"
	}
	if input.ProfileID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "profileId is required")
		return nil, false
	}
	if input.Mode != "text" && input.Mode != "audio" {
		httputil.WriteErr(w, http.StatusBadRequest, "mode must be text or audio")
		return nil, false
	}
	if input.Text == "" {
		if input.Mode == "audio" {
			httputil.WriteErr(w, http.StatusBadRequest, "text transcript is required for audio mode")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "text is required")
		}
		return nil, false
	}
	if len([]rune(input.Text)) > maxScriptRunes {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "text must be 5,000 characters or fewer")
		return nil, false
	}
	if input.Mode == "audio" && input.Kind == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "sourceAudio is required for audio mode")
		return nil, false
	}
	if input.Mode == "text" && input.Kind != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "sourceAudio is only accepted in audio mode")
		return nil, false
	}
	return input, true
}

func (h *Handler) handleCreateJob(w http.ResponseWriter, r *http.Request) {
	caller, ok := h.uploader(w, r)
	if !ok {
		return
	}
	if h.ml == nil {
		httputil.WriteErr(w, http.StatusGone, "Local voice cloning was retired")
		return
	}
	input, ok := parseCreateJob(w, r)
	if !ok {
		return
	}
	if _, err := parseID(input.ProfileID); err != nil {
		h.writeLookupError(w, err)
		return
	}
	lock, release := h.profileLock(input.ProfileID)
	defer release()
	if !lock.TryRLock() {
		httputil.WriteErr(w, http.StatusConflict, "Voice profile is being deleted")
		return
	}
	defer lock.RUnlock()
	voiceProfile, err := h.repo.GetProfile(r.Context(), input.ProfileID, caller.ID)
	if err != nil {
		h.writeLookupError(w, err)
		return
	}
	if voiceProfile == nil {
		httputil.WriteErr(w, http.StatusNotFound, "voice profile not found")
		return
	}
	if voiceProfile.Status != "ready" {
		message := "Voice profile is not ready"
		if voiceProfile.Status == "failed" && voiceProfile.Error != "" {
			message = voiceProfile.Error
		}
		httputil.WriteErr(w, http.StatusConflict, message)
		return
	}

	jobID, err := randomUUID()
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create voice job")
		return
	}
	files, err := h.storage.jobFiles(voiceProfile.SamplePath, jobID, input.Kind)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not prepare voice job")
		return
	}
	var sourcePath *string
	if files.SourceAudioPath != "" {
		sourcePath = &files.SourceAudioPath
	}
	job, err := h.repo.CreateJob(
		r.Context(), jobID, caller.ID, input.ProfileID, input.Mode, input.Text, sourcePath,
	)
	if err != nil {
		if errors.Is(err, ErrTooManyActiveJobs) {
			httputil.WriteErr(w, http.StatusTooManyRequests, "Two voice jobs are already running")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create voice job")
		return
	}
	files, err = h.storage.PrepareJob(voiceProfile.SamplePath, job.ID, input.Kind, input.Audio)
	if err != nil {
		h.failJob(r.Context(), job.ID, caller.ID, voiceProfile.SamplePath, processingFailure(r.Context()))
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not prepare voice job")
		return
	}
	if !h.processor.submit(
		func(ctx context.Context) {
			h.runDub(ctx, caller.ID, job.ID, voiceProfile.SamplePath, files.OutputPath)
		},
		func(ctx context.Context, _ any) {
			h.failJob(
				ctx,
				job.ID,
				caller.ID,
				voiceProfile.SamplePath,
				errors.New("voice processing failed unexpectedly"),
			)
		},
	) {
		message := "Voice processing is busy. Try again shortly."
		h.failJob(r.Context(), job.ID, caller.ID, voiceProfile.SamplePath, publicWorkerMessage(message))
		w.Header().Set("Retry-After", "10")
		httputil.WriteErr(w, http.StatusServiceUnavailable, message)
		return
	}
	httputil.WriteJSON(w, http.StatusAccepted, toJobResponse(*job))
}

func (h *Handler) runDub(ctx context.Context, ownerKey, jobID, samplePath, outputPath string) {
	job, err := h.repo.GetJob(ctx, jobID, ownerKey)
	if err != nil || job == nil {
		if err != nil {
			slog.ErrorContext(ctx, "voiceclone: reload queued job", "job_id", jobID, "error", err)
			h.failJob(ctx, jobID, ownerKey, samplePath, processingFailure(ctx))
		} else {
			if cleanupErr := h.storage.DeleteJob(samplePath, jobID); cleanupErr != nil {
				slog.ErrorContext(ctx, "voiceclone: clean missing job", "job_id", jobID, "error", cleanupErr)
			}
		}
		return
	}
	lock, release := h.profileLock(job.ProfileID)
	defer release()
	lock.RLock()
	defer lock.RUnlock()

	job, err = h.repo.GetJob(ctx, jobID, ownerKey)
	if err != nil || job == nil {
		if err != nil {
			slog.ErrorContext(ctx, "voiceclone: reload locked job", "job_id", jobID, "error", err)
			h.failJob(ctx, jobID, ownerKey, samplePath, processingFailure(ctx))
		} else if cleanupErr := h.storage.DeleteJob(samplePath, jobID); cleanupErr != nil {
			slog.ErrorContext(ctx, "voiceclone: clean missing job", "job_id", jobID, "error", cleanupErr)
		}
		return
	}
	voiceProfile, err := h.repo.GetProfile(ctx, job.ProfileID, ownerKey)
	if err != nil || voiceProfile == nil {
		h.failJob(ctx, jobID, ownerKey, samplePath, errors.New("voice profile no longer exists"))
		return
	}
	samplePath = voiceProfile.SamplePath
	running, err := h.repo.MarkJobRunning(ctx, jobID, ownerKey)
	if err != nil {
		slog.ErrorContext(ctx, "voiceclone: mark job running", "job_id", jobID, "error", err)
		h.failJob(ctx, jobID, ownerKey, samplePath, processingFailure(ctx))
		return
	}
	if !running {
		return
	}
	if h.ml == nil {
		h.failJob(ctx, jobID, ownerKey, samplePath, ErrModelNotReady)
		return
	}
	if strings.TrimSpace(voiceProfile.ArtifactPath) == "" {
		h.failJob(ctx, jobID, ownerKey, samplePath, errors.New("voice profile artifact is missing"))
		return
	}
	var sourcePath *string
	if job.SourceAudioPath != "" {
		sourcePath = &job.SourceAudioPath
	}
	result, err := h.ml.Dub(ctx, DubRequest{
		JobID:           jobID,
		Mode:            job.Mode,
		ArtifactPath:    voiceProfile.ArtifactPath,
		Text:            job.Text,
		SourceAudioPath: sourcePath,
		OutputPath:      outputPath,
		Language:        "en",
	})
	if err != nil {
		h.failJob(ctx, jobID, ownerKey, samplePath, err)
		return
	}
	if err := h.storage.VerifyOutput(outputPath); err != nil {
		// The stat error names server filesystem paths; log it, don't store it.
		slog.ErrorContext(ctx, "voiceclone: verify job output", "job_id", jobID, "error", err)
		h.failJob(ctx, jobID, ownerKey, samplePath, publicWorkerMessage("Voice model did not produce audio"))
		return
	}
	outputMIME := safeOutputMIME(result.MIME)
	completed, err := h.repo.CompleteJob(ctx, jobID, ownerKey, outputPath, outputMIME)
	if err != nil {
		slog.ErrorContext(ctx, "voiceclone: complete job", "job_id", jobID, "error", err)
		h.failJob(ctx, jobID, ownerKey, samplePath, processingFailure(ctx))
	} else if !completed {
		h.failJob(ctx, jobID, ownerKey, samplePath, errors.New("voice job could not be completed"))
	} else if sourcePath != nil && h.storage != nil {
		if err := h.storage.DeleteSourceAudio(*sourcePath); err != nil {
			slog.ErrorContext(ctx, "voiceclone: finished job's source recording was not deleted", "job_id", jobID, "error", err)
		}
	}
}

func (h *Handler) failJob(
	_ context.Context,
	jobID, ownerKey, samplePath string,
	err error,
) {
	updateCtx, cancel := terminalUpdateContext()
	defer cancel()

	if cleanupErr := h.storage.DeleteJob(samplePath, jobID); cleanupErr != nil {
		slog.Error("voiceclone: clean failed job", "job_id", jobID, "error", cleanupErr)
		if !errors.Is(cleanupErr, errVoicePathOutsideDataRoot) {
			// Cleanup failed for a reason that might not recur (disk full,
			// permission race): flag the job so RecoverInterruptedWork
			// retries the deletion on the next service start instead of
			// leaving these files orphaned with only this log line.
			if markErr := h.repo.MarkCleanupPending(updateCtx, jobID); markErr != nil {
				slog.Error("voiceclone: mark cleanup pending", "job_id", jobID, "error", markErr)
			}
		}
	}
	message := publicWorkerError(err)
	if _, updateErr := h.repo.FailJob(updateCtx, jobID, ownerKey, message); updateErr != nil {
		slog.Error("voiceclone: fail job", "job_id", jobID, "error", updateErr)
	}
}

func (h *Handler) handleGetJob(w http.ResponseWriter, r *http.Request) {
	caller, ok := h.caller(w, r)
	if !ok {
		return
	}
	job, err := h.repo.GetJob(r.Context(), r.PathValue("id"), caller.ID)
	if err != nil {
		h.writeLookupError(w, err)
		return
	}
	if job == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, toJobResponse(*job))
}

func (h *Handler) handleJobAudio(w http.ResponseWriter, r *http.Request) {
	if h.blockImpersonationMedia(w, r) {
		return
	}
	caller, ok := h.caller(w, r)
	if !ok {
		return
	}
	job, err := h.repo.GetJob(r.Context(), r.PathValue("id"), caller.ID)
	if err != nil {
		h.writeLookupError(w, err)
		return
	}
	if job == nil || job.Status != "succeeded" || job.OutputPath == "" {
		httputil.WriteErr(w, http.StatusNotFound, "audio not found")
		return
	}
	h.serveAudio(w, r, job.OutputPath, job.OutputMIME, "voice-dub-"+job.ID+".wav", true)
}

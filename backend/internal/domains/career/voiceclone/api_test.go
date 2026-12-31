package voiceclone

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryStore struct {
	mu                       sync.Mutex
	profiles                 map[string]VoiceProfile
	jobs                     map[string]VoiceJob
	next                     int
	profileFailureContextErr error
	jobFailureContextErr     error
}

func newMemoryStore() *memoryStore {
	return &memoryStore{profiles: map[string]VoiceProfile{}, jobs: map[string]VoiceJob{}}
}

func (s *memoryStore) CreateProfile(
	_ context.Context, owner, name, samplePath, sampleMIME, consentVersion string,
) (*VoiceProfile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	// The real store counts and inserts under one lock; so does this one.
	owned := 0
	for _, existing := range s.profiles {
		if existing.OwnerKey == owner {
			owned++
		}
	}
	if owned >= maxProfilesPerOwner {
		return nil, ErrTooManyProfiles
	}
	s.next++
	now := time.Now()
	value := VoiceProfile{
		ID: "profile-" + string(rune('0'+s.next)), OwnerKey: owner, Name: name,
		SamplePath: samplePath, SampleMIME: sampleMIME, Status: "pending",
		ConsentVersion: consentVersion, ConsentAt: &now, CreatedAt: now, UpdatedAt: now,
	}
	s.profiles[value.ID] = value
	copy := value
	return &copy, nil
}

func (s *memoryStore) ListProfiles(_ context.Context, owner string) ([]VoiceProfile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := []VoiceProfile{}
	for _, value := range s.profiles {
		if value.OwnerKey == owner {
			out = append(out, value)
		}
	}
	return out, nil
}

func (s *memoryStore) GetProfile(_ context.Context, id, owner string) (*VoiceProfile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.profiles[id]
	if !ok || value.OwnerKey != owner {
		return nil, nil
	}
	copy := value
	return &copy, nil
}

func (s *memoryStore) MarkProfileReady(
	_ context.Context, id, owner, artifactPath string, duration int,
) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.profiles[id]
	if !ok || value.OwnerKey != owner || value.Status != "pending" {
		return false, nil
	}
	value.Status, value.Error, value.ArtifactPath = "ready", "", artifactPath
	value.DurationMS = &duration
	value.UpdatedAt = time.Now()
	s.profiles[id] = value
	return true, nil
}

func (s *memoryStore) MarkProfileFailed(
	ctx context.Context, id, owner, message string,
) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.profileFailureContextErr = ctx.Err()
	if s.profileFailureContextErr != nil {
		return false, s.profileFailureContextErr
	}
	value, ok := s.profiles[id]
	if !ok || value.OwnerKey != owner || value.Status != "pending" {
		return false, nil
	}
	value.Status, value.Error, value.UpdatedAt = "failed", message, time.Now()
	s.profiles[id] = value
	return true, nil
}

func (s *memoryStore) DeleteProfile(_ context.Context, id, owner string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.profiles[id]
	if !ok || value.OwnerKey != owner {
		return false, nil
	}
	delete(s.profiles, id)
	for jobID, job := range s.jobs {
		if job.ProfileID == id {
			delete(s.jobs, jobID)
		}
	}
	return true, nil
}

func (s *memoryStore) DeleteProfileReturningSamplePath(_ context.Context, id, owner string) (string, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.profiles[id]
	if !ok || value.OwnerKey != owner {
		return "", false, nil
	}
	delete(s.profiles, id)
	for jobID, job := range s.jobs {
		if job.ProfileID == id {
			delete(s.jobs, jobID)
		}
	}
	return value.SamplePath, true, nil
}

func (s *memoryStore) CountActiveJobsForProfile(
	_ context.Context,
	profileID, owner string,
) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	count := 0
	for _, job := range s.jobs {
		if job.ProfileID == profileID && job.OwnerKey == owner &&
			(job.Status == "queued" || job.Status == "running") {
			count++
		}
	}
	return count, nil
}

func (s *memoryStore) CreateJob(
	_ context.Context, id, owner, profileID, mode, text string, source *string,
) (*VoiceJob, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	active := 0
	for _, job := range s.jobs {
		if job.OwnerKey == owner && (job.Status == "queued" || job.Status == "running") {
			active++
		}
	}
	if active >= maxActiveJobsPerOwner {
		return nil, ErrTooManyActiveJobs
	}
	now := time.Now()
	value := VoiceJob{
		ID: id, OwnerKey: owner, ProfileID: profileID,
		Mode: mode, Text: text, Status: "queued", CreatedAt: now, UpdatedAt: now,
	}
	if source != nil {
		value.SourceAudioPath = *source
	}
	s.jobs[value.ID] = value
	copy := value
	return &copy, nil
}

func (s *memoryStore) GetJob(_ context.Context, id, owner string) (*VoiceJob, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.jobs[id]
	if !ok || value.OwnerKey != owner {
		return nil, nil
	}
	copy := value
	return &copy, nil
}

func (s *memoryStore) MarkJobRunning(_ context.Context, id, owner string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.jobs[id]
	if !ok || value.OwnerKey != owner || value.Status != "queued" {
		return false, nil
	}
	value.Status, value.UpdatedAt = "running", time.Now()
	s.jobs[id] = value
	return true, nil
}

func (s *memoryStore) CompleteJob(
	_ context.Context, id, owner, outputPath, outputMIME string,
) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.jobs[id]
	if !ok || value.OwnerKey != owner || value.Status != "running" {
		return false, nil
	}
	value.Status, value.Error = "succeeded", ""
	value.OutputPath, value.OutputMIME, value.UpdatedAt = outputPath, outputMIME, time.Now()
	s.jobs[id] = value
	return true, nil
}

func (s *memoryStore) FailJob(ctx context.Context, id, owner, message string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.jobFailureContextErr = ctx.Err()
	if s.jobFailureContextErr != nil {
		return false, s.jobFailureContextErr
	}
	value, ok := s.jobs[id]
	if !ok || value.OwnerKey != owner ||
		(value.Status != "queued" && value.Status != "running") {
		return false, nil
	}
	value.Status, value.Error, value.UpdatedAt = "failed", message, time.Now()
	s.jobs[id] = value
	return true, nil
}

func (s *memoryStore) MarkCleanupPending(context.Context, string) error { return nil }

type staticAuth struct{ caller *identitykit.Profile }

func (a staticAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.caller, 0, ""
}

type fakeML struct {
	clone func(context.Context, CloneRequest) (CloneResult, error)
	dub   func(context.Context, DubRequest) (DubResult, error)
}

func (m fakeML) Clone(ctx context.Context, request CloneRequest) (CloneResult, error) {
	if m.clone == nil {
		return CloneResult{}, ErrModelNotReady
	}
	return m.clone(ctx, request)
}

func (m fakeML) Dub(ctx context.Context, request DubRequest) (DubResult, error) {
	if m.dub == nil {
		return DubResult{}, ErrModelNotReady
	}
	return m.dub(ctx, request)
}

type apiHarness struct {
	handler *Handler
	store   *memoryStore
	storage *Storage
	mux     *http.ServeMux
}

func newAPIHarness(t *testing.T, owner string, ml VoiceML) *apiHarness {
	t.Helper()
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	store := newMemoryStore()
	handler := NewHandler(store, staticAuth{caller: &identitykit.Profile{ID: owner}}, ml, storage)
	mux := http.NewServeMux()
	handler.Register(mux)
	return &apiHarness{handler: handler, store: store, storage: storage, mux: mux}
}

func multipartFileRequest(
	t *testing.T,
	path, field, filename, contentType string,
	data []byte,
	values map[string]string,
) *http.Request {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	for key, value := range values {
		if err := writer.WriteField(key, value); err != nil {
			t.Fatal(err)
		}
	}
	header := make(textproto.MIMEHeader)
	header.Set("Content-Disposition", `form-data; name="`+field+`"; filename="`+filename+`"`)
	header.Set("Content-Type", contentType)
	part, err := writer.CreatePart(header)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, path, &body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	return request
}

// consented adds the voice-cloning consent a profile upload must carry.
func consented(values map[string]string) map[string]string {
	out := map[string]string{"consent": "true", "consentVersion": voiceConsentVersion}
	for key, value := range values {
		out[key] = value
	}
	return out
}

func serve(mux *http.ServeMux, request *http.Request) *httptest.ResponseRecorder {
	response := httptest.NewRecorder()
	mux.ServeHTTP(response, request)
	return response
}

func waitProfile(t *testing.T, store *memoryStore, id, status string) VoiceProfile {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		value, _ := store.GetProfile(context.Background(), id, "guest-1")
		if value != nil && value.Status == status {
			return *value
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("profile %s did not reach %s", id, status)
	return VoiceProfile{}
}

func waitJob(t *testing.T, store *memoryStore, id, status string) VoiceJob {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		value, _ := store.GetJob(context.Background(), id, "guest-1")
		if value != nil && value.Status == status {
			return *value
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("job %s did not reach %s", id, status)
	return VoiceJob{}
}

func decodeCreatedProfile(t *testing.T, response *httptest.ResponseRecorder) profileResponse {
	t.Helper()
	var value profileResponse
	if err := json.Unmarshal(response.Body.Bytes(), &value); err != nil {
		t.Fatal(err)
	}
	return value
}

func TestSignedInCallerCanCreateAndReuseVoiceProfile(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{
		clone: func(_ context.Context, request CloneRequest) (CloneResult, error) {
			artifact := filepath.Join(request.ArtifactDir, "voice.json")
			if err := os.WriteFile(artifact, []byte(`{"ok":true}`), 0o600); err != nil {
				t.Fatal(err)
			}
			return CloneResult{ArtifactPath: artifact, DurationMS: 6_000}, nil
		},
	})
	request := multipartFileRequest(
		t, "/api/voice/profiles", "file", "sample.wav", "audio/wav", testWAV(6_000),
		consented(map[string]string{"name": "Studio voice"}),
	)
	response := serve(harness.mux, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	created := decodeCreatedProfile(t, response)
	value := waitProfile(t, harness.store, created.ID, "ready")
	if value.OwnerKey != "guest-1" || value.Name != "Studio voice" ||
		value.DurationMS == nil || *value.DurationMS != 6_000 ||
		value.ConsentVersion != voiceConsentVersion || value.ConsentAt == nil {
		t.Fatalf("profile=%+v", value)
	}

	list := serve(harness.mux, httptest.NewRequest(http.MethodGet, "/api/voice/profiles", nil))
	if list.Code != http.StatusOK || !strings.Contains(list.Body.String(), created.ID) {
		t.Fatalf("list status=%d body=%s", list.Code, list.Body.String())
	}
	sample := serve(
		harness.mux,
		httptest.NewRequest(http.MethodGet, "/api/voice/profiles/"+created.ID+"/audio", nil),
	)
	if sample.Code != http.StatusOK || sample.Header().Get("Content-Type") != "audio/wav" {
		t.Fatalf("sample status=%d headers=%v", sample.Code, sample.Header())
	}
}

func TestProfileUploadRejectsShortWAVAndSpoofedMIME(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	short := serve(harness.mux, multipartFileRequest(
		t, "/api/voice/profiles", "file", "short.wav", "audio/wav", testWAV(5_000), consented(nil),
	))
	if short.Code != http.StatusUnprocessableEntity {
		t.Fatalf("short status=%d body=%s", short.Code, short.Body.String())
	}
	spoofed := serve(harness.mux, multipartFileRequest(
		t, "/api/voice/profiles", "file", "sample.mp3", "audio/mpeg", testWAV(6_000), consented(nil),
	))
	if spoofed.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("spoofed status=%d body=%s", spoofed.Code, spoofed.Body.String())
	}
}

func TestProfileUploadRequiresVersionedConsent(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	for name, values := range map[string]map[string]string{
		"missing":       nil,
		"not agreed":    {"consent": "false", "consentVersion": voiceConsentVersion},
		"stale version": {"consent": "true", "consentVersion": "2020-01-01"},
	} {
		response := serve(harness.mux, multipartFileRequest(
			t, "/api/voice/profiles", "file", "sample.wav", "audio/wav", testWAV(6_000), values,
		))
		if response.Code != http.StatusBadRequest || !strings.Contains(response.Body.String(), "consent") {
			t.Fatalf("%s: status=%d body=%s", name, response.Code, response.Body.String())
		}
	}
	stored, err := harness.store.ListProfiles(context.Background(), "guest-1")
	if err != nil || len(stored) != 0 {
		t.Fatalf("profiles stored without consent: %d err=%v", len(stored), err)
	}
}

func TestProfileUploadIgnoresClientDurationForMeasuredSample(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	response := serve(harness.mux, multipartFileRequest(
		t, "/api/voice/profiles", "file", "long.wav", "audio/wav", testWAV(40_000),
		consented(map[string]string{"durationMs": "10000"}),
	))
	if response.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestCloneValidatesTheModelMeasuredDuration(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{
		clone: func(_ context.Context, request CloneRequest) (CloneResult, error) {
			return CloneResult{ArtifactPath: filepath.Join(request.ArtifactDir, "voice.json"), DurationMS: 300_000}, nil
		},
	})
	value, err := harness.store.CreateProfile(
		context.Background(), "guest-1", "Long", "sample.webm", "audio/webm", voiceConsentVersion,
	)
	if err != nil {
		t.Fatal(err)
	}

	harness.handler.runClone(context.Background(), "guest-1", value.ID, t.TempDir(), 10_000)

	failed, err := harness.store.GetProfile(context.Background(), value.ID, "guest-1")
	if err != nil || failed == nil || failed.Status != "failed" || !strings.Contains(failed.Error, "between 6 and 30") {
		t.Fatalf("profile=%+v err=%v", failed, err)
	}
}

func TestNonWAVUploadReportsMissingFFprobe(t *testing.T) {
	t.Setenv("PATH", t.TempDir())
	harness := newAPIHarness(t, "guest-1", fakeML{})
	response := serve(harness.mux, multipartFileRequest(
		t,
		"/api/voice/profiles",
		"file",
		"sample.mp3",
		"audio/mpeg",
		[]byte{'I', 'D', '3', 4, 0, 0},
		consented(map[string]string{"durationMs": "8000"}),
	))
	if response.Code != http.StatusServiceUnavailable ||
		!strings.Contains(response.Body.String(), "ffprobe") {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestUnavailableModelMarksProfileFailed(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{
		clone: func(context.Context, CloneRequest) (CloneResult, error) {
			return CloneResult{}, ErrModelNotReady
		},
	})
	response := serve(harness.mux, multipartFileRequest(
		t, "/api/voice/profiles", "file", "sample.wav", "audio/wav",
		testWAV(6_000), consented(nil),
	))
	if response.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	value := waitProfile(t, harness.store, decodeCreatedProfile(t, response).ID, "failed")
	if value.Error != "Voice model not ready" {
		t.Fatalf("error=%q", value.Error)
	}
}

func TestCloneRequiresNonemptyRegularArtifactAndRecoversPanics(t *testing.T) {
	tests := []struct {
		name string
		ml   VoiceML
		want string
	}{
		{
			name: "missing artifact",
			ml: fakeML{clone: func(_ context.Context, request CloneRequest) (CloneResult, error) {
				return CloneResult{
					ArtifactPath: filepath.Join(request.ArtifactDir, "missing.json"),
					DurationMS:   6_000,
				}, nil
			}},
			want: "valid artifact",
		},
		{
			name: "worker panic",
			ml: fakeML{clone: func(context.Context, CloneRequest) (CloneResult, error) {
				panic("boom")
			}},
			want: "unexpectedly",
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			harness := newAPIHarness(t, "guest-1", test.ml)
			response := serve(harness.mux, multipartFileRequest(
				t,
				"/api/voice/profiles",
				"file",
				"sample.wav",
				"audio/wav",
				testWAV(6_000),
				consented(nil),
			))
			if response.Code != http.StatusCreated {
				t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
			}
			value := waitProfile(t, harness.store, decodeCreatedProfile(t, response).ID, "failed")
			if !strings.Contains(value.Error, test.want) {
				t.Fatalf("error=%q want substring %q", value.Error, test.want)
			}
		})
	}
}

func readyProfile(t *testing.T, harness *apiHarness) VoiceProfile {
	t.Helper()
	files, err := harness.storage.SaveProfileSample(
		audioType{MIME: "audio/wav", Extension: ".wav"}, testWAV(6_000),
	)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	artifactPath := filepath.Join(files.ArtifactDir, "voice.json")
	if err := os.WriteFile(artifactPath, []byte(`{"ok":true}`), 0o600); err != nil {
		t.Fatal(err)
	}
	value := VoiceProfile{
		ID: "47be6415-65f0-4e2b-8e35-58e59f106c3e", OwnerKey: "guest-1", Name: "Ready",
		SamplePath: files.SamplePath, SampleMIME: "audio/wav",
		ArtifactPath: artifactPath, Status: "ready", CreatedAt: now, UpdatedAt: now,
	}
	harness.store.mu.Lock()
	harness.store.profiles[value.ID] = value
	harness.store.mu.Unlock()
	return value
}

func TestFailureUpdatesUseFreshContextAfterProcessingCancellation(t *testing.T) {
	t.Run("profile", func(t *testing.T) {
		harness := newAPIHarness(t, "guest-1", fakeML{
			clone: func(ctx context.Context, _ CloneRequest) (CloneResult, error) {
				return CloneResult{}, ctx.Err()
			},
		})
		value, err := harness.store.CreateProfile(
			context.Background(), "guest-1", "Canceled", "sample.wav", "audio/wav", voiceConsentVersion,
		)
		if err != nil {
			t.Fatal(err)
		}
		ctx, cancel := context.WithCancel(context.Background())
		cancel()

		harness.handler.runClone(ctx, "guest-1", value.ID, t.TempDir(), 6_000)

		failed, err := harness.store.GetProfile(context.Background(), value.ID, "guest-1")
		if err != nil || failed == nil || failed.Status != "failed" {
			t.Fatalf("profile=%+v err=%v", failed, err)
		}
		harness.store.mu.Lock()
		updateErr := harness.store.profileFailureContextErr
		harness.store.mu.Unlock()
		if updateErr != nil {
			t.Fatalf("failure update context error=%v", updateErr)
		}
	})

	t.Run("job", func(t *testing.T) {
		harness := newAPIHarness(t, "guest-1", fakeML{
			dub: func(ctx context.Context, _ DubRequest) (DubResult, error) {
				return DubResult{}, ctx.Err()
			},
		})
		voiceProfile := readyProfile(t, harness)
		jobID, err := randomUUID()
		if err != nil {
			t.Fatal(err)
		}
		job, err := harness.store.CreateJob(
			context.Background(), jobID, "guest-1", voiceProfile.ID, "text", "hello", nil,
		)
		if err != nil {
			t.Fatal(err)
		}
		ctx, cancel := context.WithCancel(context.Background())
		cancel()

		harness.handler.runDub(
			ctx,
			"guest-1",
			job.ID,
			voiceProfile.SamplePath,
			filepath.Join(t.TempDir(), "output.wav"),
		)

		failed, err := harness.store.GetJob(context.Background(), job.ID, "guest-1")
		if err != nil || failed == nil || failed.Status != "failed" {
			t.Fatalf("job=%+v err=%v", failed, err)
		}
		harness.store.mu.Lock()
		updateErr := harness.store.jobFailureContextErr
		harness.store.mu.Unlock()
		if updateErr != nil {
			t.Fatalf("failure update context error=%v", updateErr)
		}
	})
}

func TestProfileLocksArePerProfileAndReclaimed(t *testing.T) {
	handler := &Handler{}
	first, releaseFirst := handler.profileLock("same")
	second, releaseSecond := handler.profileLock("same")
	if first != second {
		t.Fatal("same profile did not reuse its lock")
	}
	other, releaseOther := handler.profileLock("other")
	if other == first {
		t.Fatal("two profiles shared one lock")
	}
	releaseFirst()
	releaseSecond()
	releaseOther()
	if len(handler.profileLocks) != 0 {
		t.Fatalf("released locks kept: %d", len(handler.profileLocks))
	}
}

func TestDeleteIsNotBlockedByAnotherProfilesWork(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	voiceProfile := readyProfile(t, harness)
	// This id shared voiceProfile's stripe when locks were FNV-1a mod 64.
	busy, release := harness.handler.profileLock("5c0d7a2e-1f3b-4c8d-9e6f-000000000058")
	busy.RLock()
	defer release()
	defer busy.RUnlock()

	response := serve(
		harness.mux,
		httptest.NewRequest(http.MethodDelete, "/api/voice/profiles/"+voiceProfile.ID, nil),
	)
	if response.Code != http.StatusNoContent {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestInvalidProfileIDIsRejectedBeforeLocking(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	id := "not-a-uuid"
	lock, release := harness.handler.profileLock(id)
	defer release()
	lock.Lock()
	defer lock.Unlock()

	deleted := serve(
		harness.mux,
		httptest.NewRequest(http.MethodDelete, "/api/voice/profiles/"+id, nil),
	)
	if deleted.Code != http.StatusNotFound {
		t.Fatalf("delete status=%d body=%s", deleted.Code, deleted.Body.String())
	}

	request := httptest.NewRequest(
		http.MethodPost,
		"/api/voice/jobs",
		strings.NewReader(`{"profileId":"`+id+`","mode":"text","text":"hello"}`),
	)
	request.Header.Set("Content-Type", "application/json")
	created := serve(harness.mux, request)
	if created.Code != http.StatusNotFound {
		t.Fatalf("create status=%d body=%s", created.Code, created.Body.String())
	}
}

func TestTextJobRunsAndDownloadsAudio(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{
		dub: func(_ context.Context, request DubRequest) (DubResult, error) {
			if request.Mode != "text" || request.Text != "Hello from the cloned voice." {
				t.Fatalf("request=%+v", request)
			}
			if err := os.WriteFile(request.OutputPath, testWAV(1_000), 0o600); err != nil {
				t.Fatal(err)
			}
			return DubResult{OutputPath: request.OutputPath, MIME: "audio/wav"}, nil
		},
	})
	voiceProfile := readyProfile(t, harness)
	body := `{"profileId":"` + voiceProfile.ID + `","mode":"text","text":"Hello from the cloned voice."}`
	request := httptest.NewRequest(http.MethodPost, "/api/voice/jobs", strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := serve(harness.mux, request)
	if response.Code != http.StatusAccepted {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	var created jobResponse
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	job := waitJob(t, harness.store, created.ID, "succeeded")
	audio := serve(
		harness.mux,
		httptest.NewRequest(http.MethodGet, "/api/voice/jobs/"+job.ID+"/audio", nil),
	)
	if audio.Code != http.StatusOK || !strings.Contains(audio.Header().Get("Content-Disposition"), "attachment") {
		t.Fatalf("audio status=%d headers=%v body=%s", audio.Code, audio.Header(), audio.Body.String())
	}
}

func TestAudioJobRequiresTranscript(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	response := serve(harness.mux, multipartFileRequest(
		t, "/api/voice/jobs", "sourceAudio", "source.wav", "audio/wav",
		testWAV(1_000),
		map[string]string{"profileId": "profile-ready", "mode": "audio"},
	))
	if response.Code != http.StatusBadRequest ||
		!strings.Contains(response.Body.String(), "transcript") {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestAudioJobRunsWithRequiredTranscript(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{
		dub: func(_ context.Context, request DubRequest) (DubResult, error) {
			if request.Mode != "audio" || request.Text != "Replacement words" ||
				request.SourceAudioPath == nil {
				t.Fatalf("request=%+v", request)
			}
			if _, err := os.Stat(*request.SourceAudioPath); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(request.OutputPath, testWAV(1_000), 0o600); err != nil {
				t.Fatal(err)
			}
			return DubResult{OutputPath: request.OutputPath, MIME: "audio/wav"}, nil
		},
	})
	voiceProfile := readyProfile(t, harness)
	response := serve(harness.mux, multipartFileRequest(
		t, "/api/voice/jobs", "sourceAudio", "source.wav", "audio/wav",
		testWAV(1_000),
		map[string]string{
			"profileId": voiceProfile.ID,
			"mode":      "audio",
			"text":      "Replacement words",
		},
	))
	if response.Code != http.StatusAccepted {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	var created jobResponse
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	waitJob(t, harness.store, created.ID, "succeeded")
}

func TestTextJobEnforcesCharacterLimit(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	voiceProfile := readyProfile(t, harness)
	body, err := json.Marshal(map[string]string{
		"profileId": voiceProfile.ID,
		"mode":      "text",
		"text":      strings.Repeat("界", maxScriptRunes+1),
	})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "/api/voice/jobs", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := serve(harness.mux, request)
	if response.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestTextJobRejectsUnknownAndTrailingJSON(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	voiceProfile := readyProfile(t, harness)
	payloads := []string{
		`{"profileId":"` + voiceProfile.ID + `","mode":"text","text":"hello","extra":true}`,
		`{"profileId":"` + voiceProfile.ID + `","mode":"text","text":"hello"} {}`,
	}
	for _, payload := range payloads {
		request := httptest.NewRequest(http.MethodPost, "/api/voice/jobs", strings.NewReader(payload))
		request.Header.Set("Content-Type", "application/json")
		response := serve(harness.mux, request)
		if response.Code != http.StatusBadRequest {
			t.Fatalf("payload=%q status=%d body=%s", payload, response.Code, response.Body.String())
		}
	}
}

func TestDubPanicMarksJobFailed(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{
		dub: func(context.Context, DubRequest) (DubResult, error) {
			panic("boom")
		},
	})
	voiceProfile := readyProfile(t, harness)
	request := httptest.NewRequest(
		http.MethodPost,
		"/api/voice/jobs",
		strings.NewReader(`{"profileId":"`+voiceProfile.ID+`","mode":"text","text":"hello"}`),
	)
	request.Header.Set("Content-Type", "application/json")
	response := serve(harness.mux, request)
	if response.Code != http.StatusAccepted {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	var created jobResponse
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	job := waitJob(t, harness.store, created.ID, "failed")
	if !strings.Contains(job.Error, "unexpectedly") {
		t.Fatalf("error=%q", job.Error)
	}
	files, err := harness.storage.jobFiles(voiceProfile.SamplePath, job.ID, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(files.Root); !os.IsNotExist(err) {
		t.Fatalf("failed job directory remains: %v", err)
	}
}

func TestHandlerCloseCancelsAndDrainsJobWorker(t *testing.T) {
	started := make(chan struct{})
	canceled := make(chan struct{})
	release := make(chan struct{})
	var releaseOnce sync.Once
	releaseWorker := func() { releaseOnce.Do(func() { close(release) }) }

	harness := newAPIHarness(t, "guest-1", fakeML{
		dub: func(ctx context.Context, _ DubRequest) (DubResult, error) {
			close(started)
			<-ctx.Done()
			close(canceled)
			<-release
			return DubResult{}, ctx.Err()
		},
	})
	defer func() {
		releaseWorker()
		harness.handler.Close()
	}()
	voiceProfile := readyProfile(t, harness)
	request := httptest.NewRequest(
		http.MethodPost,
		"/api/voice/jobs",
		strings.NewReader(
			`{"profileId":"`+voiceProfile.ID+`","mode":"text","text":"hello"}`,
		),
	)
	request.Header.Set("Content-Type", "application/json")
	response := serve(harness.mux, request)
	if response.Code != http.StatusAccepted {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	var created jobResponse
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	<-started
	files, err := harness.storage.jobFiles(voiceProfile.SamplePath, created.ID, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(files.Root); err != nil {
		t.Fatalf("job directory missing before shutdown: %v", err)
	}

	closed := make(chan struct{})
	go func() {
		harness.handler.Close()
		close(closed)
	}()
	<-canceled
	select {
	case <-closed:
		t.Fatal("handler closed before its worker drained")
	default:
	}
	releaseWorker()
	select {
	case <-closed:
	case <-time.After(2 * time.Second):
		t.Fatal("handler did not drain its worker")
	}

	job := waitJob(t, harness.store, created.ID, "failed")
	if job.Error != publicWorkerError(context.Canceled) {
		t.Fatalf("error=%q", job.Error)
	}
	if _, err := os.Stat(files.Root); !os.IsNotExist(err) {
		t.Fatalf("canceled job directory remains: %v", err)
	}
	if harness.handler.processor.submit(func(context.Context) {}, nil) {
		t.Fatal("closed handler accepted new work")
	}
}

func TestJobConcurrencyCapAndOwnerIsolation(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	voiceProfile := readyProfile(t, harness)
	harness.store.mu.Lock()
	harness.store.jobs["active-1"] = VoiceJob{
		ID: "active-1", OwnerKey: "guest-1", ProfileID: voiceProfile.ID, Status: "queued",
	}
	harness.store.jobs["active-2"] = VoiceJob{
		ID: "active-2", OwnerKey: "guest-1", ProfileID: voiceProfile.ID, Status: "running",
	}
	harness.store.mu.Unlock()

	request := httptest.NewRequest(
		http.MethodPost,
		"/api/voice/jobs",
		strings.NewReader(`{"profileId":"`+voiceProfile.ID+`","mode":"text","text":"hello"}`),
	)
	request.Header.Set("Content-Type", "application/json")
	response := serve(harness.mux, request)
	if response.Code != http.StatusTooManyRequests {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	entries, err := os.ReadDir(filepath.Join(filepath.Dir(voiceProfile.SamplePath), "jobs"))
	if err != nil && !os.IsNotExist(err) {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Fatalf("rejected job files remain: %v", entries)
	}

	other := NewHandler(
		harness.store,
		staticAuth{caller: &identitykit.Profile{ID: "guest-2", IsAnonymous: true}},
		fakeML{},
		harness.storage,
	)
	otherMux := http.NewServeMux()
	other.Register(otherMux)
	denied := serve(
		otherMux,
		httptest.NewRequest(http.MethodGet, "/api/voice/profiles/"+voiceProfile.ID, nil),
	)
	if denied.Code != http.StatusNotFound {
		t.Fatalf("other owner status=%d body=%s", denied.Code, denied.Body.String())
	}

	blocked := serve(
		harness.mux,
		httptest.NewRequest(http.MethodDelete, "/api/voice/profiles/"+voiceProfile.ID, nil),
	)
	if blocked.Code != http.StatusConflict {
		t.Fatalf("delete while active status=%d body=%s", blocked.Code, blocked.Body.String())
	}
	harness.store.mu.Lock()
	delete(harness.store.jobs, "active-1")
	delete(harness.store.jobs, "active-2")
	harness.store.mu.Unlock()
	deleted := serve(
		harness.mux,
		httptest.NewRequest(http.MethodDelete, "/api/voice/profiles/"+voiceProfile.ID, nil),
	)
	if deleted.Code != http.StatusNoContent {
		t.Fatalf("delete status=%d body=%s", deleted.Code, deleted.Body.String())
	}
	if _, err := os.Stat(filepath.Dir(voiceProfile.SamplePath)); !os.IsNotExist(err) {
		t.Fatalf("profile files remain: %v", err)
	}
}

func TestDeleteRemovesProfileEvenWhenLocalCleanupFails(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	voiceProfile := readyProfile(t, harness)
	harness.store.mu.Lock()
	value := harness.store.profiles[voiceProfile.ID]
	value.SamplePath = filepath.Join(t.TempDir(), "outside.wav")
	harness.store.profiles[voiceProfile.ID] = value
	harness.store.mu.Unlock()

	response := serve(
		harness.mux,
		httptest.NewRequest(http.MethodDelete, "/api/voice/profiles/"+voiceProfile.ID, nil),
	)
	if response.Code != http.StatusNoContent {
		t.Fatalf("status=%d body=%s, want 204", response.Code, response.Body.String())
	}
	remaining, err := harness.store.GetProfile(context.Background(), voiceProfile.ID, "guest-1")
	if err != nil || remaining != nil {
		t.Fatalf("profile remained after DB-first delete: value=%+v err=%v", remaining, err)
	}
}

func TestQueueSaturationReturns503WithRetryAfter(t *testing.T) {
	t.Run("create job", func(t *testing.T) {
		harness := newAPIHarness(t, "guest-1", fakeML{})
		voiceProfile := readyProfile(t, harness)
		harness.handler.processor.Close()

		req := httptest.NewRequest(
			http.MethodPost,
			"/api/voice/jobs",
			strings.NewReader(`{"profileId":"`+voiceProfile.ID+`","mode":"text","text":"hello"}`),
		)
		req.Header.Set("Content-Type", "application/json")
		rec := serve(harness.mux, req)
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("status=%d body=%s, want 503", rec.Code, rec.Body.String())
		}
		if rec.Header().Get("Retry-After") == "" {
			t.Fatal("expected Retry-After header on 503")
		}
		harness.store.mu.Lock()
		defer harness.store.mu.Unlock()
		for _, j := range harness.store.jobs {
			if j.Status != "failed" {
				t.Fatalf("expected rejected job marked failed, got %+v", j)
			}
		}
	})

	t.Run("create profile", func(t *testing.T) {
		harness := newAPIHarness(t, "guest-1", fakeML{})
		harness.handler.processor.Close()

		rec := serve(harness.mux, multipartFileRequest(
			t, "/api/voice/profiles", "file", "sample.wav", "audio/wav",
			testWAV(6_000), consented(nil),
		))
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("status=%d body=%s, want 503", rec.Code, rec.Body.String())
		}
		if rec.Header().Get("Retry-After") == "" {
			t.Fatal("expected Retry-After header on 503")
		}
		harness.store.mu.Lock()
		defer harness.store.mu.Unlock()
		for _, p := range harness.store.profiles {
			if p.Status != "failed" {
				t.Fatalf("expected rejected profile marked failed, got %+v", p)
			}
		}
	})
}

func TestDeleteReturnsConflictInsteadOfWaitingForActiveWork(t *testing.T) {
	harness := newAPIHarness(t, "guest-1", fakeML{})
	voiceProfile := readyProfile(t, harness)
	lock, release := harness.handler.profileLock(voiceProfile.ID)
	defer release()
	lock.RLock()
	response := serve(
		harness.mux,
		httptest.NewRequest(http.MethodDelete, "/api/voice/profiles/"+voiceProfile.ID, nil),
	)
	lock.RUnlock()
	if response.Code != http.StatusConflict {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

// flakyReadyStore fails one bookkeeping call so runClone's error paths run.
type flakyReadyStore struct {
	*memoryStore
	failGet   bool
	failReady bool
}

func (s *flakyReadyStore) GetProfile(ctx context.Context, id, owner string) (*VoiceProfile, error) {
	if s.failGet {
		return nil, errors.New("db: connection reset")
	}
	return s.memoryStore.GetProfile(ctx, id, owner)
}

func (s *flakyReadyStore) MarkProfileReady(
	ctx context.Context, id, owner, artifactPath string, duration int,
) (bool, error) {
	if s.failReady {
		return false, errors.New("db: connection reset")
	}
	return s.memoryStore.MarkProfileReady(ctx, id, owner, artifactPath, duration)
}

func TestCloneBookkeepingFailureDoesNotStrandPendingProfile(t *testing.T) {
	for _, tc := range []struct {
		name               string
		failGet, failReady bool
	}{
		{name: "reload", failGet: true},
		{name: "mark ready", failReady: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			storage, err := NewStorage(t.TempDir())
			if err != nil {
				t.Fatal(err)
			}
			base := newMemoryStore()
			files, err := storage.SaveProfileSample(audioType{MIME: "audio/wav", Extension: ".wav"}, testWAV(6_000))
			if err != nil {
				t.Fatal(err)
			}
			value, err := base.CreateProfile(
				context.Background(), "guest-1", "Flaky", files.SamplePath, "audio/wav", voiceConsentVersion,
			)
			if err != nil {
				t.Fatal(err)
			}
			store := &flakyReadyStore{memoryStore: base, failGet: tc.failGet, failReady: tc.failReady}
			ml := fakeML{clone: func(_ context.Context, request CloneRequest) (CloneResult, error) {
				artifact := filepath.Join(request.ArtifactDir, "voice.json")
				if err := os.WriteFile(artifact, []byte(`{}`), 0o600); err != nil {
					t.Fatal(err)
				}
				return CloneResult{ArtifactPath: artifact, DurationMS: 6_000}, nil
			}}
			handler := NewHandler(store, staticAuth{caller: &identitykit.Profile{ID: "guest-1"}}, ml, storage)
			t.Cleanup(handler.Close)

			handler.runClone(context.Background(), "guest-1", value.ID, files.ArtifactDir, 6_000)

			got, _ := base.GetProfile(context.Background(), value.ID, "guest-1")
			if got == nil || got.Status != "failed" || got.Error != "Voice processing failed" {
				t.Fatalf("profile=%+v", got)
			}
		})
	}
}

// A delete names the profile as the caller wrote it and the dub worker as
// Postgres returns it; both spellings must meet on one lock.
func TestProfileLockIsSharedAcrossIDSpellings(t *testing.T) {
	h := &Handler{}
	const id = "1f0c9a52-3b7e-4d1a-9c2e-5a6b7c8d9e0f"
	running, releaseRunning := h.profileLock(id)
	defer releaseRunning()
	running.RLock()
	defer running.RUnlock()

	deleting, releaseDeleting := h.profileLock(strings.ToUpper(id))
	defer releaseDeleting()
	if deleting.TryLock() {
		deleting.Unlock()
		t.Fatal("an upper-case delete took the profile lock while a dub held it")
	}
}

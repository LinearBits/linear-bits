package voiceclone

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type recoveryStoreStub struct {
	jobs       []JobCleanup
	failCalled bool
	terminal   bool
	listCalls  int

	pending      map[string]JobCleanup
	clearedCalls []string
}

func (s *recoveryStoreStub) ListJobsForCleanup(context.Context) ([]JobCleanup, error) {
	s.listCalls++
	if s.terminal {
		return nil, nil
	}
	return append([]JobCleanup(nil), s.jobs...), nil
}

func (s *recoveryStoreStub) FailInterruptedWork(context.Context) error {
	s.failCalled = true
	s.terminal = true
	return nil
}

func (s *recoveryStoreStub) ListFailedJobsPendingCleanup(context.Context) ([]JobCleanup, error) {
	out := make([]JobCleanup, 0, len(s.pending))
	for _, job := range s.pending {
		out = append(out, job)
	}
	return out, nil
}

func (s *recoveryStoreStub) ClearCleanupPending(_ context.Context, id string) error {
	s.clearedCalls = append(s.clearedCalls, id)
	delete(s.pending, id)
	return nil
}

func (s *recoveryStoreStub) MarkCleanupPending(_ context.Context, id string) error {
	if s.pending == nil {
		s.pending = map[string]JobCleanup{}
	}
	for _, job := range s.jobs {
		if job.ID == id {
			s.pending[id] = job
			return nil
		}
	}
	if job, ok := s.pending[id]; ok {
		s.pending[id] = job
	}
	return nil
}

func TestRecoverInterruptedWorkCleansJobDirectories(t *testing.T) {
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	profileFiles, err := storage.SaveProfileSample(
		audioType{MIME: "audio/wav", Extension: ".wav"},
		testWAV(6_000),
	)
	if err != nil {
		t.Fatal(err)
	}
	ids := []string{
		"90e5fd51-b34a-477c-b2e3-3486a79c68ad",
		"9e0ced58-a230-48df-a2ca-3a4613796430",
	}
	store := &recoveryStoreStub{}
	for _, id := range ids {
		files, err := storage.PrepareJob(profileFiles.SamplePath, id, nil, nil)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(files.OutputPath, []byte("partial"), 0o600); err != nil {
			t.Fatal(err)
		}
		store.jobs = append(store.jobs, JobCleanup{ID: id, SamplePath: profileFiles.SamplePath})
	}

	if err := RecoverInterruptedWork(context.Background(), store, storage); err != nil {
		t.Fatal(err)
	}
	if !store.failCalled {
		t.Fatal("interrupted database work was not marked failed")
	}
	for _, job := range store.jobs {
		files, err := storage.jobFiles(job.SamplePath, job.ID, nil)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := os.Stat(files.Root); !os.IsNotExist(err) {
			t.Fatalf("job %s directory remains: %v", job.ID, err)
		}
	}
}

// Regression coverage for the bug where dropping 'failed' from
// ListVoiceJobsForCleanup's status filter (so it only selects genuinely
// interrupted 'queued'/'running' work) also removed the only path that ever
// retried a job whose on-disk cleanup itself failed — orphaning those files
// forever with no other sweeper. cleanup_pending (migration 201) restores the
// retry without reopening interrupted-work recovery to terminal jobs.
func TestRecoverInterruptedWorkRetriesFailedJobCleanupPending(t *testing.T) {
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	profileFiles, err := storage.SaveProfileSample(
		audioType{MIME: "audio/wav", Extension: ".wav"},
		testWAV(6_000),
	)
	if err != nil {
		t.Fatal(err)
	}
	jobID := "90e5fd51-b34a-477c-b2e3-3486a79c68ad"
	files, err := storage.PrepareJob(profileFiles.SamplePath, jobID, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(files.OutputPath, []byte("partial"), 0o600); err != nil {
		t.Fatal(err)
	}
	store := &recoveryStoreStub{
		pending: map[string]JobCleanup{
			jobID: {ID: jobID, SamplePath: profileFiles.SamplePath},
		},
	}

	if err := RecoverInterruptedWork(context.Background(), store, storage); err != nil {
		t.Fatal(err)
	}
	if len(store.clearedCalls) != 1 || store.clearedCalls[0] != jobID {
		t.Fatalf("clearedCalls = %v, want exactly [%s] once cleanup succeeded", store.clearedCalls, jobID)
	}
	if _, ok := store.pending[jobID]; ok {
		t.Fatal("job remained pending after a successful retry")
	}
	if _, statErr := os.Stat(files.Root); !os.IsNotExist(statErr) {
		t.Fatalf("job directory remains: %v", statErr)
	}
}

// Regression coverage for the gap left by the fix above: ListJobsForCleanup's
// interrupted-work jobs (queued/running at crash time) never had a way to
// enter cleanup_pending in the first place, since RecoveryStore lacked
// MarkCleanupPending — a transient cleanup failure during startup recovery,
// as opposed to the runtime failJob path, was orphaned just the same, only
// one call path earlier.
func TestRecoverInterruptedWorkMarksPendingOnTransientCleanupFailure(t *testing.T) {
	if os.Geteuid() == 0 {
		t.Skip("running as root bypasses the permission failure this test relies on")
	}
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	profileFiles, err := storage.SaveProfileSample(
		audioType{MIME: "audio/wav", Extension: ".wav"},
		testWAV(6_000),
	)
	if err != nil {
		t.Fatal(err)
	}
	jobID := "90e5fd51-b34a-477c-b2e3-3486a79c68ad"
	files, err := storage.PrepareJob(profileFiles.SamplePath, jobID, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	jobsDir := filepath.Dir(files.Root)
	if err := os.Chmod(jobsDir, 0o500); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(jobsDir, 0o700) })

	store := &recoveryStoreStub{jobs: []JobCleanup{{ID: jobID, SamplePath: profileFiles.SamplePath}}}
	if err := RecoverInterruptedWork(context.Background(), store, storage); err != nil {
		t.Fatal(err)
	}
	if _, ok := store.pending[jobID]; !ok {
		t.Fatal("interrupted-work job whose cleanup failed transiently was not marked cleanup_pending")
	}
}

func TestRecoverInterruptedWorkSkipsOutOfRootStaleJobsAsTerminal(t *testing.T) {
	parent := t.TempDir()
	storage, err := NewStorage(filepath.Join(parent, "current"))
	if err != nil {
		t.Fatal(err)
	}
	jobID := "90e5fd51-b34a-477c-b2e3-3486a79c68ad"
	staleProfileRoot := filepath.Join(parent, "stale", "profiles", "profile")
	staleSamplePath := filepath.Join(staleProfileRoot, "sample.wav")
	staleJobRoot := filepath.Join(staleProfileRoot, "jobs", jobID)
	if err := os.MkdirAll(staleJobRoot, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(staleSamplePath, testWAV(6_000), 0o600); err != nil {
		t.Fatal(err)
	}
	marker := filepath.Join(staleJobRoot, "output.wav")
	if err := os.WriteFile(marker, []byte("must remain"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := storage.DeleteJob(staleSamplePath, jobID); !errors.Is(err, errVoicePathOutsideDataRoot) {
		t.Fatalf("DeleteJob error = %v, want out-of-root sentinel", err)
	}

	var logs bytes.Buffer
	previousLogger := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previousLogger) })
	store := &recoveryStoreStub{jobs: []JobCleanup{{ID: jobID, SamplePath: staleSamplePath}}}

	if err := RecoverInterruptedWork(context.Background(), store, storage); err != nil {
		t.Fatal(err)
	}
	if !store.failCalled || !store.terminal {
		t.Fatal("stale recovery work was not moved to a terminal state")
	}
	if _, err := os.Stat(marker); err != nil {
		t.Fatalf("out-of-root job data was touched: %v", err)
	}
	if strings.Contains(logs.String(), `"level":"ERROR"`) {
		t.Fatalf("terminal stale path emitted an error-level log: %s", logs.String())
	}
	if !strings.Contains(logs.String(), "voiceclone: stale recovery path skipped") {
		t.Fatalf("terminal stale path was not recorded as skipped: %s", logs.String())
	}

	logs.Reset()
	if err := RecoverInterruptedWork(context.Background(), store, storage); err != nil {
		t.Fatal(err)
	}
	if store.listCalls != 2 {
		t.Fatalf("ListJobsForCleanup calls = %d, want 2", store.listCalls)
	}
	if logs.Len() != 0 {
		t.Fatalf("terminal job was selected again: %s", logs.String())
	}
}

type orphanSweepStoreStub struct {
	recoveryStoreStub
	live []string
	err  error
}

func (s *orphanSweepStoreStub) ListProfileSamplePaths(context.Context) ([]string, error) {
	return s.live, s.err
}

func TestRecoverInterruptedWorkRemovesErasedProfileFiles(t *testing.T) {
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	wav := audioType{MIME: "audio/wav", Extension: ".wav"}
	kept, err := storage.SaveProfileSample(wav, testWAV(6_000))
	if err != nil {
		t.Fatal(err)
	}
	erased, err := storage.SaveProfileSample(wav, testWAV(6_000))
	if err != nil {
		t.Fatal(err)
	}
	uploading, err := storage.SaveProfileSample(wav, testWAV(6_000))
	if err != nil {
		t.Fatal(err)
	}
	old := time.Now().Add(-2 * orphanProfileGrace)
	for _, root := range []string{kept.Root, erased.Root} {
		if err := os.Chtimes(root, old, old); err != nil {
			t.Fatal(err)
		}
	}

	failing := &orphanSweepStoreStub{err: errors.New("db down")}
	if err := RecoverInterruptedWork(context.Background(), failing, storage); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(erased.Root); err != nil {
		t.Fatalf("a failed live-profile read must not delete anything: %v", err)
	}

	// The live row names the kept profile under another spelling of the root.
	otherSpelling := filepath.Join(t.TempDir(), "profiles", filepath.Base(kept.Root), filepath.Base(kept.SamplePath))
	store := &orphanSweepStoreStub{live: []string{otherSpelling}}
	if err := RecoverInterruptedWork(context.Background(), store, storage); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(erased.Root); !os.IsNotExist(err) {
		t.Fatalf("erased profile files remain: %v", err)
	}
	if _, err := os.Stat(kept.SamplePath); err != nil {
		t.Fatalf("live profile sample was removed: %v", err)
	}
	if _, err := os.Stat(uploading.SamplePath); err != nil {
		t.Fatalf("an upload inside the grace window was removed: %v", err)
	}
}

func TestOrphanSweepSkipsTheSharedDefaultRoot(t *testing.T) {
	root := t.TempDir()
	storage := &Storage{root: root}
	if err := os.MkdirAll(filepath.Join(root, "profiles", strings.Repeat("a", 32)), 0o700); err != nil {
		t.Fatal(err)
	}
	removed, err := storage.SweepOrphanedProfiles(nil, time.Now().Add(time.Hour))
	if err != nil || removed != 0 {
		t.Fatalf("removed=%d err=%v; a defaulted root must never be swept", removed, err)
	}
}

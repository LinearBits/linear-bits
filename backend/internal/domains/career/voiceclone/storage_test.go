package voiceclone

import (
	"os"
	"path/filepath"
	"testing"
)

func TestStorageKeepsProfileAndJobFilesInsideRoot(t *testing.T) {
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	profileFiles, err := storage.SaveProfileSample(audioType{MIME: "audio/wav", Extension: ".wav"}, testWAV(6_000))
	if err != nil {
		t.Fatal(err)
	}
	jobID := "9ca65eb1-0fba-4ae9-9148-94d7d66bcb72"
	jobFiles, err := storage.PrepareJob(
		profileFiles.SamplePath,
		jobID,
		&audioType{MIME: "audio/webm", Extension: ".webm"},
		[]byte{0x1a, 0x45, 0xdf, 0xa3, 0},
	)
	if err != nil {
		t.Fatal(err)
	}
	if filepath.Dir(filepath.Dir(jobFiles.Root)) != profileFiles.Root {
		t.Fatalf("job root %q is not nested under profile %q", jobFiles.Root, profileFiles.Root)
	}
	if filepath.Base(jobFiles.Root) != jobID {
		t.Fatalf("job root %q does not use job id %q", jobFiles.Root, jobID)
	}
	if err := os.WriteFile(jobFiles.OutputPath, testWAV(1_000), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := storage.VerifyOutput(jobFiles.OutputPath); err != nil {
		t.Fatal(err)
	}
	artifactPath := filepath.Join(profileFiles.ArtifactDir, "voice.json")
	if err := os.WriteFile(artifactPath, []byte(`{"ok":true}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := storage.VerifyArtifact(artifactPath); err != nil {
		t.Fatal(err)
	}
	if err := storage.VerifyArtifact(profileFiles.ArtifactDir); err == nil {
		t.Fatal("artifact directory was accepted")
	}
	if err := storage.DeleteProfile(profileFiles.SamplePath); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(profileFiles.Root); !os.IsNotExist(err) {
		t.Fatalf("profile directory remains: %v", err)
	}
}

func TestStorageRejectsPathsOutsideConfiguredRoot(t *testing.T) {
	storage, err := NewStorage(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	outside := filepath.Join(t.TempDir(), "outside.wav")
	if _, _, err := storage.Open(outside); err == nil {
		t.Fatal("outside path was accepted")
	}
	if err := storage.DeleteProfile(outside); err == nil {
		t.Fatal("outside profile path was accepted")
	}
}

func TestStorageOpenRejectsSymlinkInsideRoot(t *testing.T) {
	root := t.TempDir()
	storage, err := NewStorage(root)
	if err != nil {
		t.Fatal(err)
	}
	outside := filepath.Join(t.TempDir(), "secret.wav")
	if err := os.WriteFile(outside, []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(root, "profiles", "link.wav")
	if err := os.Symlink(outside, link); err != nil {
		t.Skipf("symlink unsupported: %v", err)
	}
	if file, _, err := storage.Open(link); err == nil {
		file.Close()
		t.Fatal("Open followed a symlink out of the data root")
	}
}

package voiceclone

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

type Storage struct {
	root string
	// dedicated is set when the root was configured rather than defaulted. The
	// fallback temp root can be shared by processes on other databases, so the
	// orphan sweep never runs against it.
	dedicated bool
}

var errVoicePathOutsideDataRoot = errors.New("voice path is outside the configured data directory")

type ProfileFiles struct {
	Root        string
	SamplePath  string
	ArtifactDir string
}

type JobFiles struct {
	Root            string
	SourceAudioPath string
	OutputPath      string
}

func NewStorage(root string) (*Storage, error) {
	root = strings.TrimSpace(root)
	dedicated := root != ""
	if root == "" {
		root = defaultVoiceDataDir()
	}
	absolute, err := filepath.Abs(root)
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(absolute, "profiles"), 0o700); err != nil {
		return nil, fmt.Errorf("create voice data directory: %w", err)
	}
	return &Storage{root: filepath.Clean(absolute), dedicated: dedicated}, nil
}

func NewStorageFromEnv() (*Storage, error) {
	return NewStorage(config.LoadVoiceClone().DataDir)
}

func defaultVoiceDataDir() string {
	if tmp := strings.TrimSpace(os.TempDir()); tmp != "" {
		// Prefer a process-writable temp root in container deploys where
		// the image filesystem is not writable under the app cwd.
		candidate := filepath.Join(tmp, "voice-clone")
		if err := os.MkdirAll(filepath.Join(candidate, "profiles"), 0o700); err == nil {
			return candidate
		}
	}
	cwd, err := os.Getwd()
	if err != nil {
		return filepath.Join(".tmp", "voice-clone")
	}
	for dir, depth := cwd, 0; depth < 6; depth++ {
		if isLinearPadRoot(dir) {
			return filepath.Join(dir, ".tmp", "voice-clone")
		}
		sibling := filepath.Join(dir, "linear-pad")
		if isLinearPadRoot(sibling) {
			return filepath.Join(sibling, ".tmp", "voice-clone")
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return filepath.Join(cwd, ".tmp", "voice-clone")
}

func isLinearPadRoot(path string) bool {
	info, err := os.Stat(filepath.Join(path, "web"))
	return err == nil && info.IsDir()
}

func randomKey() (string, error) {
	value := make([]byte, 16)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	return hex.EncodeToString(value), nil
}

func randomUUID() (string, error) {
	value := make([]byte, 16)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	value[6] = (value[6] & 0x0f) | 0x40
	value[8] = (value[8] & 0x3f) | 0x80
	return fmt.Sprintf(
		"%x-%x-%x-%x-%x",
		value[0:4], value[4:6], value[6:8], value[8:10], value[10:16],
	), nil
}

func (s *Storage) SaveProfileSample(kind audioType, data []byte) (ProfileFiles, error) {
	key, err := randomKey()
	if err != nil {
		return ProfileFiles{}, err
	}
	root := filepath.Join(s.root, "profiles", key)
	if err := os.MkdirAll(root, 0o700); err != nil {
		return ProfileFiles{}, err
	}
	samplePath := filepath.Join(root, "sample"+kind.Extension)
	if err := os.WriteFile(samplePath, data, 0o600); err != nil {
		_ = os.RemoveAll(root)
		return ProfileFiles{}, err
	}
	artifactDir := filepath.Join(root, "artifacts")
	if err := os.MkdirAll(artifactDir, 0o700); err != nil {
		_ = os.RemoveAll(root)
		return ProfileFiles{}, err
	}
	return ProfileFiles{Root: root, SamplePath: samplePath, ArtifactDir: artifactDir}, nil
}

func (s *Storage) jobFiles(samplePath, jobID string, kind *audioType) (JobFiles, error) {
	if _, err := parseID(jobID); err != nil {
		return JobFiles{}, err
	}
	profileRoot, err := s.profileRoot(samplePath)
	if err != nil {
		return JobFiles{}, err
	}
	root := filepath.Join(profileRoot, "jobs", jobID)
	files := JobFiles{Root: root, OutputPath: filepath.Join(root, "output.wav")}
	if kind != nil {
		files.SourceAudioPath = filepath.Join(root, "source"+kind.Extension)
	}
	return files, nil
}

func (s *Storage) PrepareJob(
	samplePath, jobID string,
	kind *audioType,
	data []byte,
) (JobFiles, error) {
	files, err := s.jobFiles(samplePath, jobID, kind)
	if err != nil {
		return JobFiles{}, err
	}
	if err := os.MkdirAll(files.Root, 0o700); err != nil {
		return JobFiles{}, err
	}
	if kind != nil {
		if err := os.WriteFile(files.SourceAudioPath, data, 0o600); err != nil {
			_ = os.RemoveAll(files.Root)
			return JobFiles{}, err
		}
	}
	return files, nil
}

func (s *Storage) profileRoot(samplePath string) (string, error) {
	path, err := s.safePath(samplePath)
	if err != nil {
		return "", err
	}
	root := filepath.Dir(path)
	relative, err := filepath.Rel(filepath.Join(s.root, "profiles"), root)
	if err != nil || relative == "." || strings.Contains(relative, string(filepath.Separator)) ||
		relative == ".." || strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
		return "", errors.New("invalid voice profile storage path")
	}
	return root, nil
}

func (s *Storage) ResolveArtifactPath(samplePath, reported, fallback string) (string, error) {
	profileRoot, err := s.profileRoot(samplePath)
	if err != nil {
		return "", err
	}
	path := strings.TrimSpace(reported)
	if path == "" {
		path = fallback
	}
	absolute, err := filepath.Abs(path)
	if err != nil {
		return "", err
	}
	relative, err := filepath.Rel(profileRoot, absolute)
	if err != nil || relative == ".." || strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
		return "", errors.New("voice artifact escaped its profile directory")
	}
	return filepath.Clean(absolute), nil
}

func (s *Storage) resolveExistingSafePath(path string) (string, error) {
	safe, err := s.safePath(path)
	if err != nil {
		return "", err
	}
	realRoot, err := filepath.EvalSymlinks(s.root)
	if err != nil {
		return "", err
	}
	realPath, err := filepath.EvalSymlinks(safe)
	if err != nil {
		return "", err
	}
	rel, err := filepath.Rel(realRoot, realPath)
	if err != nil || rel == "." || rel == ".." ||
		strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", errVoicePathOutsideDataRoot
	}
	return realPath, nil
}

func (s *Storage) VerifyOutput(path string) error {
	safe, err := s.resolveExistingSafePath(path)
	if err != nil {
		return err
	}
	//nolint:gosec // G703: safe is validated by resolveExistingSafePath above.
	info, err := os.Lstat(safe)
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() || info.Size() <= 0 {
		return errors.New("voice output is empty")
	}
	return nil
}

func (s *Storage) VerifyArtifact(path string) error {
	safe, err := s.resolveExistingSafePath(path)
	if err != nil {
		return err
	}
	//nolint:gosec // G703: safe is validated by resolveExistingSafePath above.
	info, err := os.Lstat(safe)
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() || info.Size() <= 0 {
		return errors.New("voice artifact is empty or not a regular file")
	}
	return nil
}

func (s *Storage) Open(path string) (*os.File, fs.FileInfo, error) {
	safe, err := s.resolveExistingSafePath(path)
	if err != nil {
		return nil, nil, err
	}
	// Verify leaf is not a symlink and open only after confirming the full
	// resolved path stays inside the resolved data root.
	//nolint:gosec // G703: safe is validated by resolveExistingSafePath above.
	if link, err := os.Lstat(safe); err != nil {
		return nil, nil, err
	} else if link.Mode()&os.ModeSymlink != 0 {
		return nil, nil, errors.New("voice asset is not a regular file")
	}
	//nolint:gosec // G703: safe is validated by resolveExistingSafePath and Lstat above.
	file, err := os.Open(safe)
	if err != nil {
		return nil, nil, err
	}
	info, err := file.Stat()
	if err != nil {
		file.Close()
		return nil, nil, err
	}
	if !info.Mode().IsRegular() {
		file.Close()
		return nil, nil, errors.New("voice asset is not a regular file")
	}
	return file, info, nil
}

func (s *Storage) DeleteProfile(samplePath string) error {
	root, err := s.profileRoot(samplePath)
	if err != nil {
		return err
	}
	//nolint:gosec // G703: root is validated by profileRoot above.
	return os.RemoveAll(root)
}

var profileDirName = regexp.MustCompile(`^[0-9a-f]{32}$`)

// SweepOrphanedProfiles removes profile directories no stored profile points
// at. Account erasure deletes voice_profiles rows in SQL and never reaches the
// disk, so without this a deleted account's voice sample, model artifact and
// dubs stayed behind indefinitely. livePaths is every stored sample_path;
// directories modified after cutoff are kept because an upload writes its
// files before its row exists. A profile is matched by its random directory
// name, not its full path, so a row written under another spelling of the same
// root (a symlink, a relative VOICE_CLONE_DATA_DIR) still protects its files.
func (s *Storage) SweepOrphanedProfiles(livePaths []string, cutoff time.Time) (int, error) {
	if s == nil || !s.dedicated {
		return 0, nil
	}
	live := make(map[string]bool, len(livePaths))
	for _, samplePath := range livePaths {
		dir := filepath.Dir(filepath.Clean(strings.TrimSpace(samplePath)))
		if filepath.Base(filepath.Dir(dir)) == "profiles" {
			live[filepath.Base(dir)] = true
		}
	}
	profilesDir := filepath.Join(s.root, "profiles")
	entries, err := os.ReadDir(profilesDir)
	if err != nil {
		return 0, err
	}
	removed := 0
	var firstErr error
	for _, entry := range entries {
		if !entry.IsDir() || !profileDirName.MatchString(entry.Name()) {
			continue
		}
		if live[entry.Name()] {
			continue
		}
		dir := filepath.Join(profilesDir, entry.Name())
		info, err := entry.Info()
		if err != nil || info.ModTime().After(cutoff) {
			continue
		}
		if err := os.RemoveAll(dir); err != nil {
			if firstErr == nil {
				firstErr = err
			}
			continue
		}
		removed++
	}
	return removed, firstErr
}

func (s *Storage) DeleteJob(samplePath, jobID string) error {
	files, err := s.jobFiles(samplePath, jobID, nil)
	if err != nil {
		return err
	}
	return os.RemoveAll(files.Root)
}

func (s *Storage) DeleteSourceAudio(sourcePath string) error {
	safe, err := s.safePath(sourcePath)
	if err != nil {
		return err
	}
	//nolint:gosec // G703: safe is validated by safePath above.
	if err := os.Remove(safe); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}

func (s *Storage) safePath(path string) (string, error) {
	absolute, err := filepath.Abs(strings.TrimSpace(path))
	if err != nil {
		return "", err
	}
	relative, err := filepath.Rel(s.root, absolute)
	if err != nil || relative == "." || relative == ".." ||
		strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
		return "", errVoicePathOutsideDataRoot
	}
	return filepath.Clean(absolute), nil
}

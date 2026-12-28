package authoring

import (
	"encoding/json"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
)

func (h *Handler) animationMeta(id string) (any, error) {
	var manifest struct {
		Animations []map[string]any `json:"animations"`
	}
	raw, err := os.ReadFile(filepath.Join(h.packageRoot(), "manifest.json"))
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(raw, &manifest); err != nil {
		return nil, err
	}
	for _, item := range manifest.Animations {
		if item["id"] == id {
			return item, nil
		}
	}
	return nil, nil
}

func (h *Handler) knownProblem(id string) (bool, error) {
	meta, err := h.animationMeta(id)
	if err != nil {
		return false, err
	}
	return meta != nil || h.findSource(id) != "", nil
}

func (h *Handler) findSource(id string) string {
	for _, name := range []string{"index.tsx", "index.ts"} {
		file := filepath.Join(h.srcRoot(), id, name)
		if resolved, ok := inside(h.srcRoot(), file); ok {
			//nolint:gosec // G703: resolved is verified contained within h.srcRoot() by inside().
			if _, err := os.Stat(resolved); err == nil {
				return resolved
			}
		}
	}
	for _, dir := range []string{
		filepath.Join(h.srcRoot(), "imported", "prepSimulators", "problems"),
		filepath.Join(h.srcRoot(), "imported", "simulators", "problems"),
	} {
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, entry := range entries {
			name := entry.Name()
			if entry.IsDir() || (!strings.HasSuffix(name, ".ts") && !strings.HasSuffix(name, ".tsx")) {
				continue
			}
			file := filepath.Join(dir, name)
			body, err := os.ReadFile(file)
			if err != nil {
				continue
			}
			if sourceDeclaresID(string(body), id) {
				return file
			}
		}
	}
	return ""
}

func inside(root, target string) (string, bool) {
	root = filepath.Clean(root)
	resolved := filepath.Clean(target)
	rel, err := filepath.Rel(root, resolved)
	if err != nil {
		return "", false
	}
	if rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", false
	}
	return resolved, true
}

func readOptional(path string) (*string, error) {
	body, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	text := string(body)
	return &text, nil
}

func atomicWrite(path string, body []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), filepath.Base(path)+".tmp-*")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	defer os.Remove(tmpName)
	if _, err := tmp.Write(body); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmpName, path)
}

func (h *Handler) writeVariant(journalPath, indexPath, variantsPath, sourcePath, originalIndex, originalVariants, nextIndex, nextVariants, src string) error {
	journal := map[string]any{
		"version":          1,
		"indexFile":        indexPath,
		"variantsFile":     variantsPath,
		"sourceFile":       sourcePath,
		"originalIndex":    originalIndex,
		"originalVariants": originalVariants,
		"nextIndexHash":    contentHash(nextIndex),
		"nextVariantsHash": contentHash(nextVariants),
		"sourceHash":       contentHash(src),
	}
	raw, err := json.Marshal(journal)
	if err != nil {
		return err
	}
	if err := atomicWrite(journalPath, append(raw, '\n')); err != nil {
		return err
	}
	// Every failure past this point rolls back through the journal, so a
	// stale journal can never revert a later edit on the next startup.
	steps := []func() error{
		func() error { return os.MkdirAll(filepath.Dir(sourcePath), 0o755) },
		func() error { return atomicWrite(sourcePath, []byte(src)) },
		func() error { return atomicWrite(indexPath, []byte(nextIndex)) },
		func() error { return atomicWrite(variantsPath, []byte(nextVariants)) },
		func() error { return os.Remove(journalPath) },
	}
	for _, step := range steps {
		if err := step(); err != nil {
			h.recoverJournal()
			return err
		}
	}
	return nil
}

// recoverJournal rolls back an AddVariant that did not finish. The journal is
// only trusted to restore the two registry files this handler writes and to
// remove a source file under the animations root; a journal naming any other
// path is left alone rather than overwriting it. Each file is only rolled back
// while it still holds exactly what the interrupted write put there, so edits
// made after the crash (a git pull, a hand edit) survive recovery.
func (h *Handler) recoverJournal() {
	journalPath := h.journalPath()
	raw, err := os.ReadFile(journalPath)
	if err != nil {
		return
	}
	var journal struct {
		Version          int    `json:"version"`
		IndexFile        string `json:"indexFile"`
		VariantsFile     string `json:"variantsFile"`
		SourceFile       string `json:"sourceFile"`
		OriginalIndex    string `json:"originalIndex"`
		OriginalVariants string `json:"originalVariants"`
		NextIndexHash    string `json:"nextIndexHash"`
		NextVariantsHash string `json:"nextVariantsHash"`
		SourceHash       string `json:"sourceHash"`
	}
	if err := json.Unmarshal(raw, &journal); err != nil || journal.Version != 1 {
		return
	}
	if _, ok := inside(h.srcRoot(), journal.SourceFile); !ok {
		return
	}
	if filepath.Clean(journal.IndexFile) != filepath.Clean(h.indexPath()) ||
		filepath.Clean(journal.VariantsFile) != filepath.Clean(h.variantsPath()) {
		return
	}
	var rollbackErr error
	if stillWrittenBy(journal.IndexFile, journal.NextIndexHash) {
		if err := atomicWrite(journal.IndexFile, []byte(journal.OriginalIndex)); err != nil {
			rollbackErr = errors.Join(rollbackErr, err)
		}
	}
	if stillWrittenBy(journal.VariantsFile, journal.NextVariantsHash) {
		if err := atomicWrite(journal.VariantsFile, []byte(journal.OriginalVariants)); err != nil {
			rollbackErr = errors.Join(rollbackErr, err)
		}
	}
	if stillWrittenBy(journal.SourceFile, journal.SourceHash) {
		if err := os.Remove(journal.SourceFile); err != nil && !errors.Is(err, os.ErrNotExist) {
			rollbackErr = errors.Join(rollbackErr, err)
		}
	}
	if rollbackErr != nil {
		slog.Warn("authoring journal rollback incomplete; retaining journal for retry", "journal", journalPath, "error", rollbackErr)
		return
	}
	_ = os.Remove(journalPath)
}

// stillWrittenBy reports whether path holds the content an interrupted write
// produced. Journals from before hashes were recorded roll back unconditionally.
func stillWrittenBy(path, wantHash string) bool {
	if wantHash == "" {
		return true
	}
	body, err := os.ReadFile(path)
	if err != nil {
		return false
	}
	return contentHash(string(body)) == wantHash
}

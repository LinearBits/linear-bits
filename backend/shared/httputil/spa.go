package httputil

import (
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

var defaultSPAReservedPrefixes = []string{
	"/api/",
	"/internal/",
	"/ws/",
	"/healthz",
	"/readyz",
	"/workerz",
	"/version",
	"/metrics",
	"/openapi.json",
	"/docs",
}

// NewSPAHandler returns an http.Handler serving a standalone Vite SPA from
// distDir when distDir/index.html exists, or nil when distDir is empty or missing.
// Non-GET/HEAD requests and reserved API/ops prefixes always return 404.
// Requests whose clean basename contains a dot must resolve to an existing file
// under distDir; extensionless navigation paths fall back to index.html.
func NewSPAHandler(distDir string, extraReservedPrefixes ...string) http.Handler {
	cleanedDir := strings.TrimSpace(distDir)
	if cleanedDir == "" {
		return nil
	}
	absDir, err := filepath.Abs(cleanedDir)
	if err != nil {
		return nil
	}
	info, err := os.Stat(filepath.Join(absDir, "index.html"))
	if err != nil || info.IsDir() {
		return nil
	}

	reserved := make([]string, 0, len(defaultSPAReservedPrefixes)+len(extraReservedPrefixes))
	reserved = append(reserved, defaultSPAReservedPrefixes...)
	reserved = append(reserved, extraReservedPrefixes...)

	rootFS := os.DirFS(absDir)
	fileServer := http.FileServer(http.FS(rootFS))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.NotFound(w, r)
			return
		}
		if hasRawDotDotSegment(r.URL.Path) {
			http.NotFound(w, r)
			return
		}
		cleanPath := path.Clean("/" + r.URL.Path)
		if isReservedSPAPath(cleanPath, reserved) {
			http.NotFound(w, r)
			return
		}

		rel := strings.TrimPrefix(cleanPath, "/")
		if rel != "" && rel != "." {
			if st, statErr := fs.Stat(rootFS, rel); statErr == nil && !st.IsDir() {
				setSPACacheHeaders(w, cleanPath)
				fileServer.ServeHTTP(w, r)
				return
			}
			// Missing static assets (.js, .css, .map, images) must return 404
			// rather than silently serving index.html.
			if strings.Contains(path.Base(cleanPath), ".") {
				http.NotFound(w, r)
				return
			}
		}

		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFileFS(w, r, rootFS, "index.html")
	})
}

func hasRawDotDotSegment(rawPath string) bool {
	for _, seg := range strings.Split(rawPath, "/") {
		if seg == ".." {
			return true
		}
	}
	return false
}

func isReservedSPAPath(cleanPath string, reserved []string) bool {
	for _, prefix := range reserved {
		if prefix == "" {
			continue
		}
		if strings.HasSuffix(prefix, "/") {
			trimmed := strings.TrimSuffix(prefix, "/")
			if cleanPath == trimmed || strings.HasPrefix(cleanPath, prefix) {
				return true
			}
			continue
		}
		if cleanPath == prefix || strings.HasPrefix(cleanPath, prefix+"/") {
			return true
		}
	}
	return false
}

func setSPACacheHeaders(w http.ResponseWriter, cleanPath string) {
	base := path.Base(cleanPath)
	switch {
	case strings.Contains(cleanPath, "/assets/") && !strings.HasSuffix(cleanPath, ".html"):
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	case base == "sw.js" || base == "registerSW.js" || base == "manifest.webmanifest" || strings.HasSuffix(base, ".html"):
		w.Header().Set("Cache-Control", "no-cache")
	default:
		w.Header().Set("Cache-Control", "public, max-age=300")
	}
}

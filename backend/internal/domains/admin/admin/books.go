package admin

import (
	"context"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func findPrivateBitsAsset(localRel, repoRel string) string {
	if _, err := os.Stat(localRel); err == nil {
		return localRel
	}
	if priv, ok := os.LookupEnv("LINEARBITS_PRIVATE_ROOT"); ok {
		priv = strings.TrimSpace(priv)
		if priv == "" {
			return localRel
		}
		candidate := filepath.Join(priv, "linear-bits", filepath.FromSlash(repoRel))
		if _, statErr := os.Stat(candidate); statErr == nil {
			return candidate
		}
		return localRel
	}
	dir, err := os.Getwd()
	if err != nil {
		return localRel
	}
	for range 7 {
		candidate := filepath.Join(dir, "linear-private", "linear-bits", filepath.FromSlash(repoRel))
		if _, statErr := os.Stat(candidate); statErr == nil {
			return candidate
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return localRel
}

func (h *Handler) handleProblemMemoryRoomsBook(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow, noarchive")
	if _, ok := h.adminProfileWith(w, r, func(p *identitykit.Profile) bool {
		role := p.ResolvedAdminRole()
		return (role == identitykit.RoleOwner || role == identitykit.RoleAdmin) && p.CanViewModule(identitykit.ModuleContent)
	}); !ok {
		return
	}
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && auth.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "hidden while impersonating")
		return
	}
	path := strings.TrimSpace(os.Getenv("PROBLEM_MEMORY_ROOMS_PDF"))
	if path == "" {
		path = findPrivateBitsAsset("private/books/problem-memory-rooms.pdf", "backend/private/books/problem-memory-rooms.pdf")
	}
	file, err := os.Open(path)
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "book unavailable")
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "book unavailable")
		return
	}
	var signature [5]byte
	if _, err = io.ReadFull(file, signature[:]); err != nil || string(signature[:]) != "%PDF-" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "book unavailable")
		return
	}
	if _, err = file.Seek(0, io.SeekStart); err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "book unavailable")
		return
	}
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", `attachment; filename="problem-memory-rooms.pdf"`)
	http.ServeContent(w, r, "problem-memory-rooms.pdf", info.ModTime(), file)
}

package admin

import (
	"context"
	"io"
	"net/http"
	"os"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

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
		path = config.PrivateAsset("private/books/problem-memory-rooms.pdf", "backend/private/books/problem-memory-rooms.pdf")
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

package admin

import (
	"context"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const memoryLanguageReviewRoot = "private/memory-language/review-2026-10-24"

var memoryLanguageReviewName = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._-]*$`)

func (h *Handler) handleMemoryLanguageReview(w http.ResponseWriter, r *http.Request) {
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

	kind, name := r.PathValue("kind"), r.PathValue("name")
	contentType := ""
	switch {
	case kind == "manifest" && (name == "manifest-2026-10-24.json" || name == "photo-catalog.json"):
		contentType = "application/json; charset=utf-8"
	case kind == "docs" && memoryLanguageReviewName.MatchString(name) && strings.HasSuffix(name, ".md"):
		contentType = "text/markdown; charset=utf-8"
	case kind == "assets" && memoryLanguageReviewName.MatchString(name) && strings.HasSuffix(name, ".webp"):
		contentType = "image/webp"
	default:
		httputil.WriteErr(w, http.StatusNotFound, "review item unavailable")
		return
	}
	root := config.String("MEMORY_LANGUAGE_REVIEW_ROOT")
	if root == "" {
		root = config.PrivateAsset(memoryLanguageReviewRoot, "backend/private/memory-language/review-2026-10-24")
	}
	//nolint:gosec // G703: kind is allowlisted and name matches memoryLanguageReviewName above.
	file, err := os.Open(filepath.Join(root, kind, name))
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "review item unavailable")
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "review item unavailable")
		return
	}
	w.Header().Set("Content-Type", contentType)
	http.ServeContent(w, r, name, info.ModTime(), file)
}

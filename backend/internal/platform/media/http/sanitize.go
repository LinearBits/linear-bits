package http

import (
	"path/filepath"
	"strings"
	"unicode"
)

// SanitizeContentDispositionFilename returns a safe filename for Content-Disposition headers.
func SanitizeContentDispositionFilename(name string) string {
	var b strings.Builder
	for _, r := range name {
		switch r {
		case '"', '\\', '\r', '\n':
			continue
		default:
			if unicode.IsPrint(r) && r < 0x7f {
				b.WriteRune(r)
			}
		}
	}
	s := b.String()
	if len(s) > 255 {
		s = s[:255]
	}
	if s == "" {
		s = "download"
	}
	return s
}

// SafeFilenameForPath returns a single path segment safe for joining under a base directory.
func SafeFilenameForPath(name string) string {
	if name == "" || strings.ContainsRune(name, 0) {
		return ""
	}
	for _, r := range name {
		if r < 0x20 || r == 0x7f || r == '/' || r == '\\' {
			return ""
		}
	}
	cleaned := filepath.Clean(name)
	if cleaned == "" || cleaned == "." || cleaned == ".." || filepath.IsAbs(cleaned) {
		return ""
	}
	if strings.ContainsRune(cleaned, filepath.Separator) {
		return ""
	}
	if len(cleaned) > 255 {
		cleaned = cleaned[:255]
	}
	return cleaned
}

// SafePathSegment rejects traversal in URL path segments used for tenant/plugin ids.
func SafePathSegment(segment string) bool {
	if segment == "" || segment == "." || segment == ".." {
		return false
	}
	for _, r := range segment {
		if r < 0x20 || r == 0x7f || r == '/' || r == '\\' {
			return false
		}
	}
	return len(segment) <= 128
}

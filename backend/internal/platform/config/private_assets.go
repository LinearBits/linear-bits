package config

import (
	"os"
	"path/filepath"
	"strings"
)

// PrivateAsset locates a runtime file that lives in the private sibling
// repository and is staged beside the server in a release image. It returns localRel when it exists, otherwise the copy at repoRel in
// LINEARBITS_PRIVATE_ROOT or a linear-private checkout above the working
// directory. It falls back to localRel, so a caller's open reports the miss.
func PrivateAsset(localRel, repoRel string) string {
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

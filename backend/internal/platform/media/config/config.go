// Package config is the media store's view of internal/platform/config, which
// reads and parses its environment (config.Media).
package config

import platformconfig "github.com/LinearBits/linear-bits/internal/platform/config"

// Config holds the media store's runtime settings.
type Config = platformconfig.Media

// Load reads the media settings from the process environment.
func Load() Config { return platformconfig.LoadMedia() }

// ResolveStorageProvider picks s3 when configured, otherwise local; an
// explicit STORAGE_PROVIDER=s3|local wins.
func ResolveStorageProvider(c Config) string { return platformconfig.ResolveMediaStorageProvider(c) }

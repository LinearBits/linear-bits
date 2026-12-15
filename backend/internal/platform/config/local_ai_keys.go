package config

import (
	"os"
	"path/filepath"
	"strings"
)

// LocalAIKeyFiles maps a file in the local secrets directory to the env var it fills.
var LocalAIKeyFiles = []struct{ File, Env string }{
	{"openai-api-key", "OPENAI_API_KEY"},
	{"anthropic-api-key", "ANTHROPIC_API_KEY"},
	{"gemini-api-key", "GEMINI_API_KEY"},
	{"elevenlabs-api-key", "ELEVENLABS_API_KEY"},
}

// LocalSecretsDir is LINEARBITS_SECRETS_DIR, else ~/.config/linearbits.
func LocalSecretsDir() string {
	if dir := strings.TrimSpace(os.Getenv("LINEARBITS_SECRETS_DIR")); dir != "" {
		return dir
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return ""
	}
	return filepath.Join(home, ".config", "linearbits")
}

// LoadLocalAIKeys fills unset AI provider keys from LocalSecretsDir so a local
// API uses the developer's own keys by default. It never runs in production,
// never overrides a non-empty env value, and LINEARBITS_LOCAL_AI_KEYS=off
// disables it. Returns the env var names it set (never the values).
func LoadLocalAIKeys() []string {
	if IsProduction() {
		return nil
	}
	switch strings.ToLower(strings.TrimSpace(os.Getenv("LINEARBITS_LOCAL_AI_KEYS"))) {
	case "0", "off", "false", "no":
		return nil
	}
	dir := LocalSecretsDir()
	if dir == "" {
		return nil
	}
	var loaded []string
	for _, k := range LocalAIKeyFiles {
		if strings.TrimSpace(os.Getenv(k.Env)) != "" {
			continue
		}
		raw, err := os.ReadFile(filepath.Join(dir, k.File))
		if err != nil {
			continue
		}
		key := strings.TrimSpace(string(raw))
		if key == "" {
			continue
		}
		if os.Setenv(k.Env, key) == nil {
			loaded = append(loaded, k.Env)
		}
	}
	return loaded
}

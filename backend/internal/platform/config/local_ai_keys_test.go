package config

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func setupLocalAIKeys(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	t.Setenv("LINEARBITS_SECRETS_DIR", dir)
	t.Setenv("LINEARBITS_LOCAL_AI_KEYS", "")
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID"} {
		t.Setenv(name, "")
	}
	for _, k := range LocalAIKeyFiles {
		t.Setenv(k.Env, "")
	}
	write := func(file, body string) {
		if err := os.WriteFile(filepath.Join(dir, file), []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	write("openai-api-key", "sk-local-openai\n")
	write("anthropic-api-key", "  sk-ant-local  ")
	write("gemini-api-key", "\n")
	return dir
}

func TestLoadLocalAIKeysFillsUnsetKeys(t *testing.T) {
	setupLocalAIKeys(t)
	t.Setenv("ANTHROPIC_API_KEY", "from-env")

	got := LoadLocalAIKeys()

	if want := []string{"OPENAI_API_KEY"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("loaded = %v, want %v", got, want)
	}
	if v := os.Getenv("OPENAI_API_KEY"); v != "sk-local-openai" {
		t.Fatalf("OPENAI_API_KEY = %q", v)
	}
	if v := os.Getenv("ANTHROPIC_API_KEY"); v != "from-env" {
		t.Fatalf("ANTHROPIC_API_KEY overridden: %q", v)
	}
	if v := os.Getenv("GEMINI_API_KEY"); v != "" {
		t.Fatalf("blank file set GEMINI_API_KEY = %q", v)
	}
}

func TestLoadLocalAIKeysSkipsProductionAndOptOut(t *testing.T) {
	for name, env := range map[string][2]string{
		"production": {"APP_ENV", "production"},
		"railway":    {"RAILWAY_ENVIRONMENT_ID", "abc"},
		"opt-out":    {"LINEARBITS_LOCAL_AI_KEYS", "off"},
	} {
		t.Run(name, func(t *testing.T) {
			setupLocalAIKeys(t)
			t.Setenv(env[0], env[1])
			if got := LoadLocalAIKeys(); got != nil {
				t.Fatalf("loaded = %v, want none", got)
			}
			if v := os.Getenv("OPENAI_API_KEY"); v != "" {
				t.Fatalf("OPENAI_API_KEY = %q", v)
			}
		})
	}
}

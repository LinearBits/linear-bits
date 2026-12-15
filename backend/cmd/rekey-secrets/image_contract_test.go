package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestImageAndRunbookInvokeRekeyBinaryDirectly(t *testing.T) {
	dockerfile := readContractFile(t, filepath.Join("..", "..", "..", "Dockerfile"))
	for _, required := range []string{
		"-/go/pkg/mod,target=/go/pkg/mod,sharing=locked",
		"-/root/.cache/go-build,target=/root/.cache/go-build,sharing=locked",
		`go build -ldflags="-s -w" -o /out/bin/rekey-secrets ./cmd/rekey-secrets`,
		"/app/rekey-secrets",
		`CMD ["node", "productionServer.mjs"]`,
	} {
		if !strings.Contains(dockerfile, required) {
			t.Fatalf("Dockerfile missing rekey image contract %q", required)
		}
	}

	runbook := readContractFile(t, filepath.Join("..", "..", "..", "docs", "SECRETS_ENCRYPTION_KEY_ROTATION.md"))
	for _, required := range []string{
		"railway ssh --service linearbits-app --environment development -- /app/rekey-secrets --apply --batch-size 100",
		"railway ssh --service linearbits-app --environment production -- /app/rekey-secrets --apply --batch-size 100",
		"docker run --rm --entrypoint /app/rekey-secrets",
		"Do not run `docker run <image> /app/rekey-secrets ...`",
	} {
		if !strings.Contains(runbook, required) {
			t.Fatalf("runbook missing direct rekey invocation contract %q", required)
		}
	}
	if strings.Contains(runbook, "docker run --rm linear-pad:<immutable-release-tag> /app/rekey-secrets") {
		t.Fatal("runbook passes the rekey path to the gameserver entrypoint")
	}
}

func readContractFile(t *testing.T, path string) string {
	t.Helper()
	content, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(content)
}

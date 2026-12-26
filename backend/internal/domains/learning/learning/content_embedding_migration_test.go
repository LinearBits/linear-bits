package learning

import (
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

func TestContentEditInvalidatesStoredEmbedding(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile(
		"migrations/learn/001_learn_schema.sql",
	)
	if err != nil {
		t.Fatalf("read migration: %v", err)
	}
	sql := strings.ToLower(string(body))
	for _, want := range []string{
		"before update of title, summary, learning_objectives, skill_ids on learn.items",
		"new.embedding := '{}'::double precision[]",
		"new.embedding_model := ''",
		"new.embedding_dimensions := 0",
	} {
		if !strings.Contains(sql, want) {
			t.Fatalf("migration does not enforce %q", want)
		}
	}
}

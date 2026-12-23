package learning

import (
	"os"
	"strings"
	"testing"
)

func TestCatalogSearchExcludesRetiredPadVectors(t *testing.T) {
	b, err := os.ReadFile("../content/ownership_embedding_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), "not like $2") || !strings.Contains(retiredPadMLEmbeddingPattern, "padml:") {
		t.Fatal("the catalog query must exclude stored vectors from the retired local model")
	}
}

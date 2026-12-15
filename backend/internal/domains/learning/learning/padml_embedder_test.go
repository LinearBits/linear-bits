package learning

import (
	"strings"
	"testing"
)

func TestCatalogSearchExcludesRetiredPadVectors(t *testing.T) {
	if !strings.Contains(listItemsWithEmbeddingsQuery, "not like 'padml:%'") {
		t.Fatal("the catalog query must exclude stored vectors from the retired local model")
	}
}

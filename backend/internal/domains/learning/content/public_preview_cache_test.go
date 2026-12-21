package content

import (
	"context"
	"testing"
)

func TestPublicPreviewCacheRebuildsAfterACatalogWrite(t *testing.T) {
	cc := newContentCache()
	var c publicPreviewCache
	builds := 0
	build := func(context.Context) ([]PublicProblemPreview, error) {
		builds++
		return []PublicProblemPreview{{ItemID: "two-sum"}}, nil
	}
	for range 2 {
		if _, err := c.load(context.Background(), cc.catalogToken, build); err != nil {
			t.Fatal(err)
		}
	}
	if builds != 1 {
		t.Fatalf("builds = %d, want 1 before any write", builds)
	}
	cc.invalidateCatalog()
	if _, err := c.load(context.Background(), cc.catalogToken, build); err != nil {
		t.Fatal(err)
	}
	if builds != 2 {
		t.Fatalf("builds = %d, want a rebuild after the catalog generation moved", builds)
	}
}

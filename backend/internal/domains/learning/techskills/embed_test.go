package techskills

import (
	"strings"
	"testing"
)

func TestValidateEmbeddedCatalog(t *testing.T) {
	if err := ValidateEmbeddedCatalog(); err != nil {
		t.Fatal(err)
	}
}

func TestParseEmbeddedCatalogRejectsInvalidInventory(t *testing.T) {
	tests := []struct {
		name string
		body string
		want string
	}{
		{name: "no categories", body: `{"categories":[],"skills":[{"id":"skill"}]}`, want: "no categories"},
		{name: "no skills", body: `{"categories":[{"id":"cat"}],"skills":[]}`, want: "no skills"},
		{name: "blank category id", body: `{"categories":[{"id":" "}],"skills":[{"id":"skill"}]}`, want: "blank id"},
		{name: "duplicate category id", body: `{"categories":[{"id":"cat"},{"id":"cat"}],"skills":[{"id":"skill"}]}`, want: "duplicate category id"},
		{name: "blank skill id", body: `{"categories":[{"id":"cat"}],"skills":[{"id":" "}]}`, want: "blank id"},
		{name: "duplicate skill id", body: `{"categories":[{"id":"cat"}],"skills":[{"id":"skill"},{"id":"skill"}]}`, want: "duplicate skill id"},
		{name: "blank category reference", body: `{"categories":[{"id":"cat"}],"skills":[{"id":"skill","categoryIds":[" "]}]}`, want: "blank category id"},
		{name: "duplicate category reference", body: `{"categories":[{"id":"cat"}],"skills":[{"id":"skill","categoryIds":["cat","cat"]}]}`, want: "repeats category id"},
		{name: "unknown category reference", body: `{"categories":[{"id":"cat"}],"skills":[{"id":"skill","categoryIds":["missing"]}]}`, want: "unknown category id"},
		{name: "blank related target", body: `{"categories":[{"id":"cat"}],"skills":[{"id":"skill","related":[{"toId":" "}]}]}`, want: "blank target id"},
		{name: "duplicate related target", body: `{"categories":[{"id":"cat"}],"skills":[{"id":"skill","related":[{"toId":"other"},{"toId":"other"}]},{"id":"other"}]}`, want: "repeats related skill id"},
		{name: "unknown related target", body: `{"categories":[{"id":"cat"}],"skills":[{"id":"skill","related":[{"toId":"missing"}]}]}`, want: "unknown related skill id"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := parseEmbeddedCatalog([]byte(tt.body))
			if err == nil || !strings.Contains(err.Error(), tt.want) {
				t.Fatalf("error = %v, want substring %q", err, tt.want)
			}
		})
	}
}

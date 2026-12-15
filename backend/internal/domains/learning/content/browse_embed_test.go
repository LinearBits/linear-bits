package content

import (
	"strings"
	"testing"
)

func TestValidateEmbeddedBrowseTaxonomy(t *testing.T) {
	if err := ValidateEmbeddedBrowseTaxonomy(); err != nil {
		t.Fatal(err)
	}
}

func TestParseEmbeddedBrowseTaxonomyRejectsInvalidInventory(t *testing.T) {
	tests := []struct {
		name string
		body string
		want string
	}{
		{name: "no tracks", body: `{"tracks":[],"categories":[{"id":"cat"}]}`, want: "no tracks"},
		{name: "no categories", body: `{"tracks":[{"id":"track"}],"categories":[]}`, want: "no categories"},
		{name: "blank track id", body: `{"tracks":[{"id":" "}],"categories":[{"id":"cat"}]}`, want: "blank id"},
		{name: "duplicate track id", body: `{"tracks":[{"id":"track"},{"id":"track"}],"categories":[{"id":"cat"}]}`, want: "duplicate track id"},
		{name: "blank category id", body: `{"tracks":[{"id":"track"}],"categories":[{"id":" "}]}`, want: "blank id"},
		{name: "duplicate category id", body: `{"tracks":[{"id":"track"}],"categories":[{"id":"cat"},{"id":"cat"}]}`, want: "duplicate category id"},
		{name: "blank course id", body: `{"tracks":[{"id":"track"}],"categories":[{"id":"cat","sources":[{"courseId":" "}]}]}`, want: "blank course id"},
		{name: "duplicate course id", body: `{"tracks":[{"id":"track"}],"categories":[{"id":"cat","sources":[{"courseId":"course"},{"courseId":"course"}]}]}`, want: "repeats course id"},
		{name: "blank category reference", body: `{"tracks":[{"id":"track","categoryIds":[" "]}],"categories":[{"id":"cat"}]}`, want: "blank category id"},
		{name: "duplicate category reference", body: `{"tracks":[{"id":"track","categoryIds":["cat","cat"]}],"categories":[{"id":"cat"}]}`, want: "repeats category id"},
		{name: "unknown category reference", body: `{"tracks":[{"id":"track","categoryIds":["missing"]}],"categories":[{"id":"cat"}]}`, want: "unknown category id"},
		{name: "invalid item mode", body: `{"tracks":[{"id":"track"}],"categories":[{"id":"cat","itemMode":"unknown","curriculumContract":"lesson-only"}]}`, want: "invalid item mode"},
		{name: "invalid completion rule", body: `{"tracks":[{"id":"track"}],"categories":[{"id":"cat","itemMode":"curriculum","curriculumContract":"unknown"}]}`, want: "invalid curriculum contract"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := parseEmbeddedBrowseTaxonomy([]byte(tt.body))
			if err == nil || !strings.Contains(err.Error(), tt.want) {
				t.Fatalf("error = %v, want substring %q", err, tt.want)
			}
		})
	}
}

package calendly

import (
	"strings"
	"testing"
)

func TestValidateReasonCountsCharacters(t *testing.T) {
	if _, ok := validateReason(strings.Repeat("م", 400)); !ok {
		t.Fatal("a 400-character Arabic reason was refused")
	}
	if _, ok := validateReason("م"); ok {
		t.Fatal("a one-character reason was accepted")
	}
	if _, ok := validateReason(strings.Repeat("a", 501)); ok {
		t.Fatal("a 501-character reason was accepted")
	}
}

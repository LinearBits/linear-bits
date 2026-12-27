package voiceclone

import (
	"context"
	"fmt"
	"strings"
	"testing"
)

func TestPublicWorkerErrorHidesContextErrors(t *testing.T) {
	for _, cause := range []error{context.Canceled, context.DeadlineExceeded} {
		got := publicWorkerError(fmt.Errorf("dub: %w", cause))
		if strings.Contains(got, "context") || !strings.Contains(got, "Try again") {
			t.Errorf("publicWorkerError(%v) = %q", cause, got)
		}
	}
}

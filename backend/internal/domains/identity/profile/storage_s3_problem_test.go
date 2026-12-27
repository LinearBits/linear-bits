package profile

import (
	"errors"
	"fmt"
	"strings"
	"testing"
)

func TestS3TestProblemNamesTheSetting(t *testing.T) {
	for status, want := range map[int]string{403: "access key", 404: "bucket", 301: "region"} {
		if got := s3TestProblem(fmt.Errorf("put: %w", s3StatusError(status))); !strings.Contains(got, want) {
			t.Errorf("status %d: %q does not mention %q", status, got, want)
		}
	}
	if got := s3TestProblem(errors.New("dial tcp 10.0.0.1: refused")); got != "S3 connection test failed" {
		t.Errorf("a transport error reached the caller: %q", got)
	}
}

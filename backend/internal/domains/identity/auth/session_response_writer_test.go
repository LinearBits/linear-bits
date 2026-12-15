package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSessionResponseWriterDropsCanceledCommitFailure(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	recorder := httptest.NewRecorder()
	writer := &sessionResponseWriter{
		ResponseWriter: recorder,
		request:        httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil).WithContext(ctx),
	}

	writer.writeCommitError(context.Canceled)

	if !writer.written || !writer.failed {
		t.Fatalf("writer state = written %v failed %v, want terminal cancellation", writer.written, writer.failed)
	}
	if recorder.Body.Len() != 0 || recorder.Header().Get("Content-Type") != "" {
		t.Fatalf("canceled session commit wrote a response: headers=%v body=%q", recorder.Header(), recorder.Body.String())
	}
}

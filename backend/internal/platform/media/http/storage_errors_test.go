package http

import (
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

func TestRespondDownloadErrorSeparatesMissingFromOutage(t *testing.T) {
	rec := httptest.NewRecorder()
	respondDownloadError(rec, "k", fmt.Errorf("open k: %w", storage.ErrNotFound))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("missing object status = %d, want 404", rec.Code)
	}
	rec = httptest.NewRecorder()
	respondDownloadError(rec, "k", errors.New("s3: connection reset"))
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("backend failure status = %d, want 502", rec.Code)
	}
}

func TestRespondUploadErrorMapsOverflowTo413(t *testing.T) {
	rec := httptest.NewRecorder()
	respondUploadError(rec, fmt.Errorf("write: %w", &http.MaxBytesError{Limit: 10}))
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want 413", rec.Code)
	}
	rec = httptest.NewRecorder()
	respondUploadError(rec, errors.New("disk full"))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", rec.Code)
	}
}

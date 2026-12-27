package httputil

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestWriteDecodeErrTellsTooLargeFromMalformed(t *testing.T) {
	for _, tc := range []struct {
		body string
		want int
		text string
	}{
		{`{"a":"` + strings.Repeat("x", 100) + `"}`, http.StatusRequestEntityTooLarge, "too big"},
		{`{"a":`, http.StatusBadRequest, "bad json"},
	} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(tc.body))
		var dst map[string]any
		err := json.NewDecoder(http.MaxBytesReader(rec, req.Body, 32)).Decode(&dst)
		WriteDecodeErr(rec, err, "bad json", "too big")
		if rec.Code != tc.want || !strings.Contains(rec.Body.String(), tc.text) {
			t.Errorf("body of %d bytes: %d %s", len(tc.body), rec.Code, rec.Body.String())
		}
	}
}

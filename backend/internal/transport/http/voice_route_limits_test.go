package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestVoiceRoutesReceiveMultipartHeadroom(t *testing.T) {
	tests := []struct {
		method string
		path   string
		want   int64
	}{
		{http.MethodPost, "/api/voice/profiles", (15 << 20) + (512 << 10)},
		{http.MethodPost, "/api/voice/jobs", (50 << 20) + (512 << 10)},
		{http.MethodGet, "/api/voice/profiles", 2 << 20},
		{http.MethodPost, "/api/voice/profiles/anything", 2 << 20},
		{http.MethodPost, "/api/other", 2 << 20},
		// Jobs résumé uploads: the handler caps the 25 MiB source file itself.
		{http.MethodPost, "/api/resumes", (25 << 20) + (512 << 10)},
		{http.MethodPost, "/api/resumes/preview", (25 << 20) + (512 << 10)},
		{http.MethodPut, "/api/resumes/r1", 2 << 20},
		// A screenshot attachment is 4 MB of base64 at the cap; on the 2 MB
		// default the whole report would 413 before the handler could drop the
		// attachment and keep the words.
		{http.MethodPost, "/api/feedback", (4 << 20) + (512 << 10)},
		{http.MethodGet, "/api/feedback", 2 << 20},
		{http.MethodPost, "/api/feedback/mine", 2 << 20},
		// Scene Book artwork is a raw image body capped at 6 MB by its handler.
		{http.MethodPost, "/api/admin/memory-scene-images", (6 << 20) + (64 << 10)},
		{http.MethodPost, "/api/admin/lesson-media", 50 << 20},
		{http.MethodGet, "/api/admin/memory-scene-images", 2 << 20},
		{http.MethodGet, "/api/admin/lesson-media", 2 << 20},
		{http.MethodPost, "/api/admin/memory-scenes/two-sum", 2 << 20},
		// A study canvas is up to 2 MB of Yjs state, base64'd into the JSON
		// body; the handler caps the body at 3 MB itself.
		{http.MethodPut, "/api/problem-canvases/three-sum-core", 3 << 20},
		{http.MethodGet, "/api/problem-canvases/three-sum-core", 2 << 20},
		{http.MethodPut, "/api/problem-canvases", 2 << 20},
	}
	for _, test := range tests {
		if jobsRouteUnlinked(test.path) {
			continue
		}
		request := httptest.NewRequest(test.method, test.path, nil)
		if got := maxRequestBodyBytes(request); got != test.want {
			t.Errorf("%s %s limit=%d want=%d", test.method, test.path, got, test.want)
		}
	}
}

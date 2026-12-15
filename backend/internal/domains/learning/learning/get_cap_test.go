package learning

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGetCapDefaultsToSyncPageNotPushMax(t *testing.T) {
	req := httptestRequest("/api/progress")
	if got := getCap(req, maxProgressPush); got != defaultSyncGetCap {
		t.Fatalf("omitted limit = %d, want %d", got, defaultSyncGetCap)
	}
	req = httptestRequest("/api/progress?limit=20")
	if got := getCap(req, maxProgressPush); got != 20 {
		t.Fatalf("explicit limit = %d, want 20", got)
	}
	req = httptestRequest("/api/progress?limit=99999")
	if got := getCap(req, maxProgressPush); got != maxProgressPush {
		t.Fatalf("oversize limit = %d, want %d", got, maxProgressPush)
	}
	req = httptestRequest("/api/enrollments")
	if got := getCap(req, maxEnrollments); got != maxEnrollments {
		t.Fatalf("small maxCap default = %d, want %d", got, maxEnrollments)
	}
}

func httptestRequest(target string) *http.Request {
	return httptest.NewRequest(http.MethodGet, target, nil)
}

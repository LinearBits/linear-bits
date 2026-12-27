package company

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSanitizeTopic(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"", "general"},
		{"   ", "general"},
		{"newsletter", "newsletter"},
		{"sales\r\nBcc: evil@x.com", "sales Bcc: evil@x.com"},
		{"multi\nline\ntopic", "multi line topic"},
		{"sa\x00les", "sa les"},
	}
	for _, tc := range cases {
		if got := sanitizeTopic(tc.in); got != tc.want {
			t.Fatalf("sanitizeTopic(%q)=%q want %q", tc.in, got, tc.want)
		}
	}
}

func TestHandleContactSaysWhichLimitWasPassed(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(stubNotifier{}, stubStore{}).Register(mux)
	post := func(name, message string) *httptest.ResponseRecorder {
		body, _ := json.Marshal(map[string]string{"name": name, "email": "a@example.com", "message": message})
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body)))
		return rr
	}
	if rr := post("Sam", strings.Repeat("a", maxMessageLen+1)); rr.Code != http.StatusBadRequest || !strings.Contains(rr.Body.String(), "4000 characters or fewer") {
		t.Fatalf("long message: status=%d body=%s", rr.Code, rr.Body.String())
	}
	if rr := post(strings.Repeat("a", maxNameLen+1), "hello there"); rr.Code != http.StatusBadRequest || !strings.Contains(rr.Body.String(), "120 characters or fewer") {
		t.Fatalf("long name: status=%d body=%s", rr.Code, rr.Body.String())
	}
	// The limit is characters, so a script with multibyte letters gets all of them.
	if rr := post("Sam", strings.Repeat("م", 3000)); rr.Code != http.StatusOK {
		t.Fatalf("3000 Arabic letters: status=%d body=%s", rr.Code, rr.Body.String())
	}
}

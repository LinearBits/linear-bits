package mail

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestThreadingHeaders(t *testing.T) {
	got := threadingHeaders("parent@x.example", []string{"<root@x.example>", "bad id", "<parent@x.example>", "a\r\nb@x"})
	if got["In-Reply-To"] != "<parent@x.example>" {
		t.Fatalf("In-Reply-To = %q", got["In-Reply-To"])
	}
	if got["References"] != "<root@x.example> <parent@x.example>" {
		t.Fatalf("References = %q", got["References"])
	}
	if threadingHeaders("", nil) != nil || threadingHeaders("no-at-sign", []string{"<>"}) != nil ||
		threadingHeaders("a\x00b@x", []string{"caf\u00e9@x", "a[1]@x"}) != nil {
		t.Fatal("expected no headers for unusable ids")
	}
}

func TestThreadingHeadersKeepsRootAndNewest(t *testing.T) {
	refs := make([]string, 0, 15)
	for i := 0; i < 15; i++ {
		refs = append(refs, string(rune('a'+i))+"@x")
	}
	got := threadingHeaders("", refs)["References"]
	want := "<a@x> <g@x> <h@x> <i@x> <j@x> <k@x> <l@x> <m@x> <n@x> <o@x>"
	if got != want {
		t.Fatalf("References = %q, want %q", got, want)
	}
}

func TestResendSendFromUsesBaseURLAndThreading(t *testing.T) {
	var payload map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/emails" {
			t.Errorf("path = %s", r.URL.Path)
		}
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &payload)
		_, _ = w.Write([]byte(`{"id":"sent-1"}`))
	}))
	defer srv.Close()

	svc := NewService(NewResendSender("re_test", "noreply@x.example").WithBaseURL(srv.URL+"/"), Config{})
	res, err := svc.SendFrom(context.Background(), SendParams{
		From: "me@careers.x.example", To: "hr@corp.example", Subject: "Re: Hi", Text: "Thanks",
		InReplyTo: "<m1@corp.example>",
	})
	if err != nil || res.ProviderID != "sent-1" {
		t.Fatalf("send = %+v, %v", res, err)
	}
	headers, _ := payload["headers"].(map[string]any)
	if headers["In-Reply-To"] != "<m1@corp.example>" || headers["References"] != "<m1@corp.example>" {
		t.Fatalf("headers = %v", headers)
	}
}

func TestResendAPIBaseRejectsNonHTTP(t *testing.T) {
	for _, raw := range []string{"", "ftp://x", "api.resend.com", "http://resend-proxy.example.com"} {
		if got := resendAPIBase(raw); got != defaultResendAPIBase {
			t.Fatalf("resendAPIBase(%q) = %q", raw, got)
		}
	}
	if got := resendAPIBase("http://127.0.0.1:4503/"); got != "http://127.0.0.1:4503" {
		t.Fatalf("got %q", got)
	}
}

func TestUsesLocalResend(t *testing.T) {
	cases := map[string]bool{"": false, "https://api.resend.com": false, "http://127.0.0.1:4513": true, "http://localhost:9/": true, "https://evil.example": false}
	for base, want := range cases {
		if got := NewService(nil, Config{ResendAPIBaseURL: base}).UsesLocalResend(); got != want {
			t.Fatalf("UsesLocalResend(%q) = %v", base, got)
		}
	}
}

func TestCompactReceivedJSONDropsBodiesWhenLarge(t *testing.T) {
	small := []byte(`{"id":"1","html":"<p>hi</p>"}`)
	if string(compactReceivedJSON(small)) != string(small) {
		t.Fatal("small payload changed")
	}
	big := []byte(`{"id":"1","message_id":"<m@x>","html":"` + strings.Repeat("a", maxStoredRawBytes) + `","text":"t"}`)
	got := string(compactReceivedJSON(big))
	var kept struct {
		MessageID string `json:"message_id"`
	}
	if strings.Contains(got, "html") || strings.Contains(got, `"text"`) || json.Unmarshal([]byte(got), &kept) != nil || kept.MessageID != "<m@x>" {
		t.Fatalf("compact = %.120s", got)
	}
	if truncateBytes("héllo", 2) != "h" {
		t.Fatalf("truncate = %q", truncateBytes("héllo", 2))
	}
}

// Anyone can mail the apply inbox. A message whose body carried a NUL (or
// half a surrogate pair in the provider JSON) failed its Postgres insert on
// every webhook retry; the fetch now hands back only storable fields.
func TestFetchReceivedEmailReturnsStorableFields(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"id":"em_1","from":"hr@x.example","to":["me\u0000@in.example"],`+
			`"subject":"Re\u0000: role","html":"<p>hi\u0000</p>","text":"hi\u0000 \ud83d","message_id":"<m@x>"}`)
	}))
	defer server.Close()
	svc := NewService(nil, Config{ResendAPIKey: "re_test", ResendAPIBaseURL: server.URL})
	got, err := svc.FetchReceivedEmail(context.Background(), "em_1")
	if err != nil {
		t.Fatal(err)
	}
	for name, value := range map[string]string{"subject": got.Subject, "html": got.HTML, "text": got.Text, "to": got.To[0]} {
		if strings.ContainsRune(value, 0) {
			t.Errorf("%s still carries a NUL: %q", name, value)
		}
	}
	if strings.Contains(string(got.RawJSON), `\u0000`) || strings.Contains(string(got.RawJSON), `\ud83d`) {
		t.Errorf("raw JSON still carries an escape jsonb refuses: %s", got.RawJSON)
	}
	var raw map[string]any
	if err := json.Unmarshal(got.RawJSON, &raw); err != nil || raw["id"] != "em_1" {
		t.Errorf("raw JSON = %s (%v), want the provider payload", got.RawJSON, err)
	}
}

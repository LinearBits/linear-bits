package feedback

import (
	"net/http"
	"testing"
)

// TestSubmitIgnoresUntrustedForwardedFor guards abuse triage: recording the
// caller-supplied leftmost X-Forwarded-For lets an abuser pin their reports on
// any address they like. Without TRUST_PROXY_HEADERS only the socket peer counts.
func TestSubmitIgnoresUntrustedForwardedFor(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "")
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})

	req := postFeedback(t, SubmitInput{
		Kind: "bug", Message: "The run button does nothing on this lesson.", App: "pad",
	})
	req.RemoteAddr = "10.0.0.9:5555"
	req.Header.Set("X-Forwarded-For", "1.2.3.4")

	if rr := serve(t, h, req); rr.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	if store.createdIP != "10.0.0.9" {
		t.Fatalf("recorded ip = %q, want the socket peer 10.0.0.9", store.createdIP)
	}
}

// TestSubmitUsesEdgeHopWhenProxyHeadersTrusted keeps the real deployment shape
// working: behind Railway the rightmost hop is the connecting client.
func TestSubmitUsesEdgeHopWhenProxyHeadersTrusted(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})

	req := postFeedback(t, SubmitInput{
		Kind: "bug", Message: "The run button does nothing on this lesson.", App: "pad",
	})
	req.RemoteAddr = "10.0.0.9:5555"
	req.Header.Set("X-Forwarded-For", "9.9.9.9, 203.0.113.7")

	if rr := serve(t, h, req); rr.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	if store.createdIP != "203.0.113.7" {
		t.Fatalf("recorded ip = %q, want the edge hop 203.0.113.7", store.createdIP)
	}
}

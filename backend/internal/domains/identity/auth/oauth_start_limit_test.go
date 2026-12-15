package auth

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// A start that arrives without a session cookie persists a new 30-day session
// row to carry the flow's binding, which is exactly what POST /api/auth/guest
// does and is limited for. Without a limit a script that never sends a cookie
// adds a row per request.

func oauthStartRequest(provider, remoteAddr string, cookie *http.Cookie) *http.Request {
	r := httptest.NewRequest(http.MethodGet, "/api/auth/"+provider+"/start", nil)
	r.RemoteAddr = remoteAddr
	if cookie != nil {
		r.AddCookie(cookie)
	}
	return r
}

func sessionCookie(w *httptest.ResponseRecorder) *http.Cookie {
	for _, c := range w.Result().Cookies() {
		if c.Name == "linear_pad_session" {
			return c
		}
	}
	return nil
}

func oauthStartHandler(t *testing.T) (*Handler, map[string]http.Handler) {
	t.Helper()
	t.Setenv("APP_URL", "https://learn.example.test")
	store := newNativeTestStore()
	h, _ := nativeExchangeHandler(store)
	h.sessions.Lifetime = 30 * 24 * time.Hour
	h.oauthCipher = newOAuthStateCipher("test-secret")
	h.google = &nativeGoogleProvider{nonce: "n"}
	h.github = &nativeGitHubProvider{}
	h.oauthStartLimit = newKeyedLimiter(3, time.Minute)
	return h, map[string]http.Handler{
		"google": h.SessionMiddleware(http.HandlerFunc(h.handleGoogleStart)),
		"github": h.SessionMiddleware(http.HandlerFunc(h.handleGitHubStart)),
	}
}

func TestOAuthStartLimitsRequestsThatWouldCreateASession(t *testing.T) {
	for _, provider := range []string{"google", "github"} {
		t.Run(provider, func(t *testing.T) {
			_, start := oauthStartHandler(t)
			tokens := map[string]bool{}
			for i := 0; i < 3; i++ {
				w := httptest.NewRecorder()
				start[provider].ServeHTTP(w, oauthStartRequest(provider, "192.0.2.10:1111", nil))
				cookie := sessionCookie(w)
				if w.Code != http.StatusSeeOther || cookie == nil {
					t.Fatalf("start %d: status=%d cookie=%v", i, w.Code, cookie)
				}
				tokens[cookie.Value] = true
			}
			if len(tokens) != 3 {
				t.Fatalf("%d distinct sessions from 3 cookie-less starts", len(tokens))
			}

			w := httptest.NewRecorder()
			start[provider].ServeHTTP(w, oauthStartRequest(provider, "192.0.2.10:2222", nil))
			if w.Code != http.StatusTooManyRequests {
				t.Fatalf("a fourth cookie-less start from the same address got %d, want 429", w.Code)
			}
			if cookie := sessionCookie(w); cookie != nil {
				t.Fatalf("the refused start still created a session: %s", cookie.Value)
			}
			if w.Header().Get("Location") != "" {
				t.Fatalf("the refused start redirected to %q", w.Header().Get("Location"))
			}

			// The budget is per address.
			other := httptest.NewRecorder()
			start[provider].ServeHTTP(other, oauthStartRequest(provider, "192.0.2.99:1111", nil))
			if other.Code != http.StatusSeeOther {
				t.Fatalf("another address was refused: %d", other.Code)
			}
		})
	}
}

// Someone who already holds a session reuses it, so the start adds no row and is
// not what the limit is for: a signed-in member linking a second provider, or a
// visitor who already has a guest session, must never be refused by it.
func TestOAuthStartWithALiveSessionIsNeverCounted(t *testing.T) {
	_, start := oauthStartHandler(t)
	first := httptest.NewRecorder()
	start["google"].ServeHTTP(first, oauthStartRequest("google", "192.0.2.20:1111", nil))
	cookie := sessionCookie(first)
	if first.Code != http.StatusSeeOther || cookie == nil {
		t.Fatalf("first start: status=%d cookie=%v", first.Code, cookie)
	}
	for i := 0; i < 20; i++ {
		w := httptest.NewRecorder()
		start["google"].ServeHTTP(w, oauthStartRequest("google", "192.0.2.20:1111", cookie))
		if w.Code != http.StatusSeeOther {
			t.Fatalf("start %d with a live session got %d", i, w.Code)
		}
	}
	// And it did not spend the address's budget on the way.
	for i := 0; i < 2; i++ {
		w := httptest.NewRecorder()
		start["google"].ServeHTTP(w, oauthStartRequest("google", "192.0.2.20:2222", nil))
		if w.Code != http.StatusSeeOther {
			t.Fatalf("cookie-less start %d after 20 session starts got %d", i, w.Code)
		}
	}
}

// Native sign-in has its own limiter, keyed the same way, so it is not charged
// twice for the one request.
func TestOAuthStartLimitLeavesNativeStartsToTheirOwnLimiter(t *testing.T) {
	h, start := oauthStartHandler(t)
	for i := 0; i < 3; i++ {
		w := httptest.NewRecorder()
		start["google"].ServeHTTP(w, oauthStartRequest("google", "192.0.2.30:1111", nil))
		if w.Code != http.StatusSeeOther {
			t.Fatalf("web start %d: %d", i, w.Code)
		}
	}
	if h.oauthStartLimit.allow("192.0.2.30") {
		t.Fatal("the web budget for this address should be spent")
	}

	r := oauthStartRequest("google", "192.0.2.30:3333", nil)
	r.URL.RawQuery = nativeRequestQuery().Encode()
	w := httptest.NewRecorder()
	start["google"].ServeHTTP(w, r)
	if w.Code != http.StatusSeeOther || !strings.Contains(w.Header().Get("Location"), "accounts.google.test") {
		t.Fatalf("a native start was refused by the web limiter: %d %q", w.Code, w.Header().Get("Location"))
	}
}

// The limit is there to stop a script, not to ration people: a wave of new
// visitors behind one shared address has to get through on the default budget.
func TestOAuthStartDefaultBudgetLeavesRoomForARealSignUpWave(t *testing.T) {
	limiter := (&Handler{}).ensureOAuthStartLimiter()
	for i := 0; i < 50; i++ {
		if !limiter.allow("198.51.100.7") {
			t.Fatalf("start %d of an organic burst from one address was refused", i)
		}
	}
	refused := false
	for i := 0; i < 1000 && !refused; i++ {
		refused = !limiter.allow("198.51.100.7")
	}
	if !refused {
		t.Fatal("a thousand back-to-back starts from one address were all accepted: there is no limit")
	}
}

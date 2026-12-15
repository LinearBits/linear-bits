package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestMiddleware_rejectsMissingToken(t *testing.T) {
	called := false
	handler := Middleware("secret")(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d want %d", rec.Code, http.StatusUnauthorized)
	}
	if called {
		t.Fatal("handler should not have been called")
	}
}

func TestMiddleware_acceptsValidToken(t *testing.T) {
	called := false
	handler := Middleware("secret")(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set(HeaderName, "secret")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d want %d", rec.Code, http.StatusOK)
	}
	if !called {
		t.Fatal("handler should have been called")
	}
}

func TestMiddleware_rejectsInvalidToken(t *testing.T) {
	called := false
	handler := Middleware("secret")(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set(HeaderName, "wrong")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized || called {
		t.Fatalf("status = %d, handler called = %v", rec.Code, called)
	}
}

func TestTenantScope_requiresHeader(t *testing.T) {
	called := false
	handler := TenantScope(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
		if tenant, ok := TenantFromContext(r.Context()); !ok || tenant != "tenant-a" {
			t.Fatalf("tenant = %q ok=%v", tenant, ok)
		}
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d want 400", rec.Code)
	}
	if called {
		t.Fatal("handler should not run")
	}
}

func TestTenantScope_acceptsHeader(t *testing.T) {
	called := false
	handler := TenantScope(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set(TenantHeaderName, "tenant-a")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d want 200", rec.Code)
	}
	if !called {
		t.Fatal("handler should run")
	}
}

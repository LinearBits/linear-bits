package httputil

import (
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDecodeJSONValidAndRejectsTrailingData(t *testing.T) {
	type payload struct {
		Name string `json:"name"`
	}
	req := httptest.NewRequest("POST", "/", strings.NewReader(`{"name":"ada"}`))
	w := httptest.NewRecorder()
	got, err := DecodeJSON[payload](w, req, 1024)
	if err != nil || got.Name != "ada" {
		t.Fatalf("got=(%+v, %v), want name=ada", got, err)
	}

	reqTrailing := httptest.NewRequest("POST", "/", strings.NewReader(`{"name":"ada"}{"extra":1}`))
	wTrailing := httptest.NewRecorder()
	if _, err := DecodeJSON[payload](wTrailing, reqTrailing, 1024); !errors.Is(err, ErrInvalidJSON) {
		t.Fatalf("trailing JSON err=%v, want ErrInvalidJSON", err)
	}
}

func TestDecodeJSONRejectsOversizeBody(t *testing.T) {
	type payload struct {
		Name string `json:"name"`
	}
	req := httptest.NewRequest("POST", "/", strings.NewReader(`{"name":"`+strings.Repeat("x", 128)+`"}`))
	w := httptest.NewRecorder()
	if _, err := DecodeJSON[payload](w, req, 32); !errors.Is(err, ErrRequestTooLarge) {
		t.Fatalf("oversize err=%v, want ErrRequestTooLarge", err)
	}
}

func TestParseLimitOffsetAndStartEnd(t *testing.T) {
	req := httptest.NewRequest("GET", "/?limit=999&offset=40&_start=100&_end=9999", nil)
	limit, offset := ParseLimitOffset(req, 25, 100)
	if limit != 100 || offset != 40 {
		t.Fatalf("ParseLimitOffset=(%d, %d), want (100, 40)", limit, offset)
	}
	start, end := ParseStartEnd(req, 50, 200)
	if start != 100 || end != 300 {
		t.Fatalf("ParseStartEnd=(%d, %d), want (100, 300)", start, end)
	}

	// _start past default end must still produce a positive window.
	reqStartOnly := httptest.NewRequest("GET", "/?_start=100", nil)
	s2, e2 := ParseStartEnd(reqStartOnly, 50, 200)
	if s2 != 100 || e2 != 150 {
		t.Fatalf("ParseStartEnd start-only=(%d, %d), want (100, 150)", s2, e2)
	}
}

// Callers without a ResponseWriter (jobs replaying a stored request) get the
// same limit: a body one byte over it was accepted, and a longer one was
// reported as malformed rather than too large.
func TestDecodeJSONWithoutWriterEnforcesTheLimit(t *testing.T) {
	type payload struct {
		Name string `json:"name"`
	}
	oversize := httptest.NewRequest("POST", "/", strings.NewReader(`{"name":"`+strings.Repeat("x", 128)+`"}`))
	if _, err := DecodeJSON[payload](nil, oversize, 32); !errors.Is(err, ErrRequestTooLarge) {
		t.Fatalf("oversize err=%v, want ErrRequestTooLarge", err)
	}
	// 5 bytes against a 4-byte limit: a complete JSON value, one byte over.
	oneOver := httptest.NewRequest("POST", "/", strings.NewReader(`12345`))
	if _, err := DecodeJSON[int](nil, oneOver, 4); !errors.Is(err, ErrRequestTooLarge) {
		t.Fatalf("one byte over err=%v, want ErrRequestTooLarge", err)
	}
	atLimit := httptest.NewRequest("POST", "/", strings.NewReader(`1234`))
	if got, err := DecodeJSON[int](nil, atLimit, 4); err != nil || got != 1234 {
		t.Fatalf("at limit = (%d, %v), want (1234, nil)", got, err)
	}
	// Padding past the limit after a valid value is still too large.
	padded := httptest.NewRequest("POST", "/", strings.NewReader(`{"name":"a"}`+strings.Repeat(" ", 64)))
	if _, err := DecodeJSON[payload](httptest.NewRecorder(), padded, 32); !errors.Is(err, ErrRequestTooLarge) {
		t.Fatalf("padded err=%v, want ErrRequestTooLarge", err)
	}
}

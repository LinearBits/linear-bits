package admin

import (
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"unicode/utf8"
)

// _start=MaxInt made the default end (start+50) wrap negative; the promo-code
// list then sliced items[total:<negative>] and panicked.
func TestParsePaginationNeverWrapsTheEnd(t *testing.T) {
	for _, raw := range []string{strconv.Itoa(int(^uint(0) >> 1)), "9223372036854775800"} {
		start, end := parsePagination(httptest.NewRequest("GET", "/?_start="+raw, nil))
		if end <= start || end-start > 200 || start < 0 {
			t.Fatalf("_start=%s gave start=%d end=%d", raw, start, end)
		}
	}
	start, end := parsePagination(httptest.NewRequest("GET", "/?_start=100&_end=120", nil))
	if start != 100 || end != 120 {
		t.Fatalf("ordinary window = %d..%d", start, end)
	}
}

// (page-1)*size overflowed to a negative OFFSET, which Postgres refuses.
func TestParseCommunityPageOffsetStaysNonNegative(t *testing.T) {
	page, size := parseCommunityPage(httptest.NewRequest("GET", "/?page=922337203685477581&pageSize=20", nil))
	if offset := (page - 1) * size; offset < 0 {
		t.Fatalf("page=%d size=%d gives offset %d", page, size, offset)
	}
}

// A long search was cut with a trailing "…", so ILIKE '%…%' matched nothing.
func TestCommunitySearchClipKeepsAPlainPrefix(t *testing.T) {
	long := strings.Repeat("a", 250)
	r := httptest.NewRequest("GET", "/?q="+long, nil)
	f, _ := parseCommunityCommentFilter(r)
	if strings.Contains(f.q, "…") || f.q != strings.Repeat("a", 200) {
		t.Fatalf("search term = %q (%d runes)", f.q, utf8.RuneCountInString(f.q))
	}
}

func TestMaskEmailKeepsMultibyteLocalPartsValid(t *testing.T) {
	for _, tc := range []struct{ in, want string }{
		{"é@x.io", "é***@x.io"},
		{"李四@x.io", "李***@x.io"},
		{"ünïcode@x.io", "ün***@x.io"},
	} {
		got := maskEmail(tc.in)
		if got != tc.want || !utf8.ValidString(got) {
			t.Errorf("maskEmail(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

package company

import "testing"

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

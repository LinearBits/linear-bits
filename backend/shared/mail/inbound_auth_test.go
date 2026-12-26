package mail

import (
	"encoding/json"
	"testing"
)

func TestSenderVerifiedRequiresDMARCAlignment(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name string
		raw  string
		want bool
	}{
		{name: "empty", raw: "", want: false},
		{name: "no authentication object", raw: `{"id":"1"}`, want: false},
		{name: "unaligned dkim pass without dmarc", raw: `{"authentication":{"dkim":"pass"}}`, want: false},
		{name: "dkim pass with dmarc fail", raw: `{"authentication":{"dkim":"pass","dmarc":"fail"}}`, want: false},
		{name: "dkim pass with dmarc quarantine", raw: `{"authentication":{"dkim":"pass","dmarc":"quarantine"}}`, want: false},
		{name: "dkim pass with dmarc reject", raw: `{"authentication":{"dkim":"pass","dmarc":"reject"}}`, want: false},
		{name: "dkim pass with dmarc none", raw: `{"authentication":{"dkim":"pass","dmarc":"none"}}`, want: false},
		{name: "spf pass only", raw: `{"authentication":{"spf":"pass"}}`, want: false},
		{name: "dmarc pass", raw: `{"authentication":{"dmarc":"pass"}}`, want: true},
		{name: "dmarc pass case and whitespace", raw: `{"authentication":{"dkim":"pass","dmarc":" PASS "}}`, want: true},
		{name: "dmarc non-string", raw: `{"authentication":{"dmarc":true}}`, want: false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := SenderVerified(json.RawMessage(tc.raw)); got != tc.want {
				t.Fatalf("SenderVerified(%s) = %v, want %v", tc.raw, got, tc.want)
			}
		})
	}
}

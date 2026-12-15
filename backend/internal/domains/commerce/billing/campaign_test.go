package billing

import "testing"

func TestNormalizeAcquisitionCampaign(t *testing.T) {
	t.Parallel()
	cases := map[string]string{
		"deadline_v1":    "deadline_v1",
		" DEADLINE_V1 ":  "deadline_v1",
		"shorts_v1":      "shorts_v1",
		"rival-premium":  "",
		"https://x.test": "",
		"":               "",
	}
	for in, want := range cases {
		if got := normalizeAcquisitionCampaign(in); got != want {
			t.Errorf("normalizeAcquisitionCampaign(%q) = %q, want %q", in, got, want)
		}
	}
}

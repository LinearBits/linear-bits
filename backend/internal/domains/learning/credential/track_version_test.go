package credential

import "testing"

func TestCompareContentVersionIsNumericPerDottedPart(t *testing.T) {
	cases := []struct {
		a, b string
		want int
	}{
		{"1.10.0", "1.9.0", 1},
		{"1.9.0", "1.10.0", -1},
		{"10", "9", 1},
		{"2", "2.0", 0},
		{"2.0.1", "2", 1},
		{"1.2.3", "1.2.3", 0},
		{"", "1", -1},
		{"1", "", 1},
		{"1.b", "1.a", 1},
	}
	for _, c := range cases {
		if got := sign(compareContentVersion(c.a, c.b)); got != c.want {
			t.Errorf("compareContentVersion(%q, %q) = %d, want %d", c.a, c.b, got, c.want)
		}
	}
}

func sign(n int) int {
	switch {
	case n > 0:
		return 1
	case n < 0:
		return -1
	}
	return 0
}

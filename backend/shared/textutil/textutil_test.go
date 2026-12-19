package textutil

import "testing"

func TestFirstNonEmpty(t *testing.T) {
	t.Parallel()
	cases := []struct {
		in   []string
		want string
	}{
		{nil, ""},
		{[]string{"", "   ", "\t\n"}, ""},
		{[]string{"", "  hello  ", "world"}, "hello"},
		{[]string{"first", "second"}, "first"},
	}
	for _, tc := range cases {
		if got := FirstNonEmpty(tc.in...); got != tc.want {
			t.Errorf("FirstNonEmpty(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

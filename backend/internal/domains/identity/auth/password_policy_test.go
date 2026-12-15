package auth

import "testing"

func TestPasswordPolicyCountsCharacters(t *testing.T) {
	if message := passwordPolicyMessage("пароль12"); message != "" {
		t.Fatalf("eight runes were rejected: %s", message)
	}
	if message := passwordPolicyMessage("пароль1"); message == "" {
		t.Fatal("seven multibyte runes were accepted")
	}
	if message := passwordPolicyMessage("short"); !stringsContains(message, "8 characters") {
		t.Fatalf("message = %q", message)
	}
	long := stringsRepeat("a", 73)
	if message := passwordPolicyMessage(long); !stringsContains(message, "72 bytes") {
		t.Fatalf("message = %q", message)
	}
}

func stringsContains(s, part string) bool {
	return len(s) >= len(part) && (s == part || len(part) == 0 || indexOf(s, part) >= 0)
}

func indexOf(s, part string) int {
	for i := 0; i+len(part) <= len(s); i++ {
		if s[i:i+len(part)] == part {
			return i
		}
	}
	return -1
}

func stringsRepeat(s string, n int) string {
	out := make([]byte, 0, len(s)*n)
	for i := 0; i < n; i++ {
		out = append(out, s...)
	}
	return string(out)
}

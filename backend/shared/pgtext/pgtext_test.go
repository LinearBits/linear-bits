package pgtext

import (
	"encoding/json"
	"testing"
)

func TestJSONB(t *testing.T) {
	tests := []struct {
		name, in, want string
	}{
		{"plain document unchanged", `{"b":1, "a":"x<y"}`, `{"b":1, "a":"x<y"}`},
		{"other escapes unchanged", `{"a":"<\né"}`, `{"a":"<\né"}`},
		{"escaped backslash is not an escape", `{"a":"\\u0000"}`, `{"a":"\\u0000"}`},
		{"NUL dropped from values and keys", `{"no\u0000te":["a\u0000b",{"c":"\u0000"}],"n":1.50}`, `{"n":1.50,"note":["ab",{"c":""}]}`},
		{"unpaired surrogate replaced", `{"t":"x\ud83dy","u":"\ude00"}`, `{"t":"x` + "�" + `y","u":"` + "�" + `"}`},
		{"paired surrogates become UTF-8", `{"t":"😀"}`, `{"t":"` + "\U0001F600" + `"}`},
	}
	for _, test := range tests {
		got, err := JSONB(json.RawMessage(test.in))
		if err != nil {
			t.Fatalf("%s: %v", test.name, err)
		}
		if string(got) != test.want {
			t.Errorf("%s: got %s, want %s", test.name, got, test.want)
		}
	}
	if _, err := JSONB(json.RawMessage(`{"a":"\u0000"`)); err == nil {
		t.Error("truncated document: want an error")
	}
}

func TestText(t *testing.T) {
	if got := Text("a\x00b\x00"); got != "ab" {
		t.Fatalf("Text = %q, want %q", got, "ab")
	}
	if got := Text("plain"); got != "plain" {
		t.Fatalf("Text = %q", got)
	}
	if got := Text("caf\xe9\x00 r\xc3sum\xc3\xa9"); got != "caf\uFFFD r\uFFFDsum\u00e9" {
		t.Fatalf("Text = %q, want invalid UTF-8 replaced and NUL dropped", got)
	}
}

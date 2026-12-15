package credential

import "testing"

func TestCanonicalJSON_GoldenVectors(t *testing.T) {
	cases := []struct {
		name string
		in   any
		want string
	}{
		{
			name: "keys sorted, nested + array + scalars",
			in: map[string]any{
				"z": `a"b`,
				"m": []any{int64(1), int64(2), true, nil},
				"a": map[string]any{"y": int64(1), "x": int64(2)},
			},
			want: `{"a":{"x":2,"y":1},"m":[1,2,true,null],"z":"a\"b"}`,
		},
		{
			name: "control chars use short and \\u forms",
			in:   map[string]any{"k": "a\b\t\n\f\r\x01b"},
			// Interpreted string: the literal JSON text is {"k":"a\b\t\n\f\rb"}.
			want: "{\"k\":\"a\\b\\t\\n\\f\\r\\u0001b\"}",
		},
		{
			name: "non-ascii value passes through as utf-8",
			in:   map[string]any{"k": "café"},
			want: `{"k":"café"}`,
		},
		{
			name: "backslash and empty object",
			in:   map[string]any{"p": `a\b`, "e": map[string]any{}},
			want: `{"e":{},"p":"a\\b"}`,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := canonicalJSON(tc.in)
			if err != nil {
				t.Fatalf("canonicalJSON: %v", err)
			}
			if string(got) != tc.want {
				t.Fatalf("canonicalJSON mismatch\n got: %s\nwant: %s", got, tc.want)
			}
		})
	}
}

func TestCanonicalJSON_Deterministic(t *testing.T) {
	// Map iteration order is randomized; canonical output must not be.
	in := map[string]any{"d": int64(4), "b": int64(2), "a": int64(1), "c": int64(3)}
	first, err := canonicalJSON(in)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 50; i++ {
		got, err := canonicalJSON(in)
		if err != nil {
			t.Fatal(err)
		}
		if string(got) != string(first) {
			t.Fatalf("non-deterministic output: %s vs %s", got, first)
		}
	}
}

func TestCanonicalJSON_RejectsFloat(t *testing.T) {
	if _, err := canonicalJSON(map[string]any{"k": 1.5}); err == nil {
		t.Fatal("expected error for float64 value")
	}
}

func TestCanonicalJSON_RejectsNonASCIIKey(t *testing.T) {
	if _, err := canonicalJSON(map[string]any{"café": int64(1)}); err == nil {
		t.Fatal("expected error for non-ascii key")
	}
}

func TestCanonicalJSON_RejectsUnsupportedType(t *testing.T) {
	if _, err := canonicalJSON(map[string]any{"k": struct{}{}}); err == nil {
		t.Fatal("expected error for unsupported type")
	}
}

package content

import "testing"

func TestNormalizeProblemInputSourceURL(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.fork.example:8443")
	tests := []struct {
		name    string
		value   string
		wantErr bool
	}{
		{name: "product root", value: "https://linearbits.com/sources/binary-search"},
		{name: "product app", value: "https://linearpad.linearbits.com/learn/binary-search"},
		{name: "configured app", value: "https://learn.fork.example:8443/sources/binary-search"},
		{name: "unconfigured port", value: "https://learn.fork.example/sources/binary-search", wantErr: true},
		{name: "unconfigured scheme", value: "http://learn.fork.example:8443/source", wantErr: true},
		{name: "url user info", value: "https://someone@learn.fork.example:8443/source", wantErr: true},
		{name: "external host", value: "https://example.com/source", wantErr: true},
		{name: "lookalike host", value: "https://linearpad.linearbits.com.example.com/source", wantErr: true},
		{name: "non-http scheme", value: "javascript:alert(1)", wantErr: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			value := test.value
			body := ProblemInput{ID: "binary-search", SourceURL: &value}
			err := normalizeProblemInput(&body, body.ID)
			if (err != nil) != test.wantErr {
				t.Fatalf("normalizeProblemInput() error = %v, wantErr %v", err, test.wantErr)
			}
			if err == nil && *body.SourceURL != test.value {
				t.Fatalf("source URL = %q, want %q", *body.SourceURL, test.value)
			}
		})
	}
}

func TestNormalizeProblemInputClearsBlankSourceURL(t *testing.T) {
	value := "  "
	body := ProblemInput{ID: "binary-search", SourceURL: &value}
	if err := normalizeProblemInput(&body, body.ID); err != nil {
		t.Fatalf("normalizeProblemInput() error = %v", err)
	}
	if body.SourceURL != nil {
		t.Fatalf("source URL = %q, want nil", *body.SourceURL)
	}
}

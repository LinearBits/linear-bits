package llm

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestOptionalFieldsMayBeMissingButProvidersSeeThemRequired(t *testing.T) {
	// A non-strict provider's reply without the newer optional fields still passes.
	reply := `{"contact":{"name":"Jane","email":"","phone":"","location":"","links":[]},"summary":"","skills":[],` +
		`"experience":[{"company":"Acme","role":"Engineer","start":"2021","end":"Present","bullets":[]}],` +
		`"projects":[{"name":"Pad","tags":[],"bullets":[]}],"education":[],"certifications":[],"awards":[],"publications":[],"languages":[]}`
	if err := validateJSONSchema([]byte(reply), resumeParseSchema); err != nil {
		t.Fatalf("reply without optional fields rejected: %v", err)
	}
	// A required field is still required.
	if err := validateJSONSchema([]byte(strings.Replace(reply, `"summary":"",`, "", 1)), resumeMappingSchema); err == nil {
		t.Fatal("reply without summary was accepted")
	}
	// What a provider receives has no private keywords, and keeps every field required.
	sent, err := json.Marshal(providerSchema(resumeParseSchema))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(sent), "x-optional") {
		t.Fatal("private keyword leaked into the provider schema")
	}
	if !strings.Contains(string(sent), `"headline"`) || !strings.Contains(string(sent), `"sectionTitles"`) {
		t.Fatal("provider schema lost the new fields")
	}
}

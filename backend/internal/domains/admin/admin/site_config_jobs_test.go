//go:build jobs_embedded && !no_jobs

package admin

import (
	"testing"

	"github.com/LinearBits/linear-job/siteconfig"
)

func TestJobsSiteConfigAdapter(t *testing.T) {
	RegisterSiteConfigBlock("jobs", siteconfig.Public, siteconfig.ValidatePatch)
	t.Cleanup(func() { delete(siteConfigBlocks, "jobs") })
	patch := map[string]any{"jobs": map[string]any{"defaultSort": "salary"}}
	if err := validateSiteConfigPatch(patch); err != nil {
		t.Fatal(err)
	}
	settings := patch["jobs"].(map[string]any)
	settings["operatorNote"] = "internal"
	public, ok := sanitizePublicSiteConfig(patch)["jobs"].(map[string]any)
	if !ok || public["defaultSort"] != "salary" || len(public) != 1 {
		t.Fatalf("public Jobs settings = %v", public)
	}
	if err := validateSiteConfigPatch(patch); err == nil {
		t.Fatal("unknown Jobs key accepted")
	}
}

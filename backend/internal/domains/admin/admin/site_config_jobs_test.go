package admin

import (
	"reflect"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

const testChromeListing = "https://chromewebstore.google.com/detail/linear-job-companion/lcjpmhejmdalhfmnomhkiaknlhdahfig"

func TestSanitizePublicSiteConfigJobs(t *testing.T) {
	public := sanitizePublicSiteConfig(map[string]any{
		"jobs": map[string]any{
			"extensionStores": map[string]any{
				"chrome":  " " + testChromeListing + " ",
				"edge":    testChromeListing, // the wrong store's host
				"firefox": "http://addons.mozilla.org/firefox/addon/x/",
				"safari":  "https://user:pw@apps.apple.com/app/x",
				"opera":   "https://addons.opera.com/x",
			},
			"defaultView":   "grid",
			"defaultSort":   "salary",
			"featuredRoles": []any{"ai", "backend", "ai", "other", "Backend", 7, " qa "},
			"operatorNote":  "must-not-leak",
		},
	})
	jobs, ok := public["jobs"].(map[string]any)
	if !ok {
		t.Fatalf("jobs block not published: %#v", public)
	}
	want := map[string]any{
		"extensionStores": map[string]any{"chrome": testChromeListing},
		"defaultView":     "grid",
		"defaultSort":     "salary",
		"featuredRoles":   []string{"ai", "backend", "qa"},
	}
	if !reflect.DeepEqual(jobs, want) {
		t.Fatalf("jobs = %#v, want %#v", jobs, want)
	}
}

func TestSanitizePublicSiteConfigJobsDropsUnusableFields(t *testing.T) {
	// Absent stays absent so the learner app keeps its defaults.
	if _, present := sanitizePublicSiteConfig(map[string]any{})["jobs"]; present {
		t.Fatal("jobs published without a stored block")
	}
	if _, present := sanitizePublicSiteConfig(map[string]any{"jobs": "on"})["jobs"]; present {
		t.Fatal("a non-object jobs value was published")
	}
	jobs, _ := sanitizePublicSiteConfig(map[string]any{
		"jobs": map[string]any{
			"extensionStores": "chrome",
			"defaultView":     "table",
			"defaultSort":     "distance",
			"featuredRoles":   "backend",
		},
	})["jobs"].(map[string]any)
	if len(jobs) != 0 {
		t.Fatalf("unusable fields published: %#v", jobs)
	}
	// A stored empty role list means "show every role", not "use the default".
	jobs, _ = sanitizePublicSiteConfig(map[string]any{
		"jobs": map[string]any{"featuredRoles": []any{}},
	})["jobs"].(map[string]any)
	if roles, ok := jobs["featuredRoles"].([]string); !ok || len(roles) != 0 {
		t.Fatalf("stored empty featuredRoles = %#v, want []", jobs["featuredRoles"])
	}
}

func TestSanitizePublicSiteConfigJobsKeepsExplicitlyDisabledStores(t *testing.T) {
	public := sanitizePublicSiteConfig(map[string]any{
		"jobs": map[string]any{
			"extensionStores": map[string]any{
				"chrome": " ",
				"edge":   "https://invalid.example/addons/detail",
			},
		},
	})
	jobs := public["jobs"].(map[string]any)
	if want := map[string]any{"chrome": ""}; !reflect.DeepEqual(jobs["extensionStores"], want) {
		t.Fatalf("extensionStores = %#v, want %#v", jobs["extensionStores"], want)
	}
}

func TestValidateJobsSiteConfigPatch(t *testing.T) {
	for _, good := range []map[string]any{
		{},
		{
			"extensionStores": map[string]any{
				"chrome":  testChromeListing,
				"edge":    "https://microsoftedge.microsoft.com/addons/detail/linear-job/abc",
				"firefox": "",
				"safari":  "https://apps.apple.com/app/linear-job/id1",
			},
			"defaultView":   "list",
			"defaultSort":   "ghost",
			"featuredRoles": []any{"leadership", "it_ops"},
		},
		{"featuredRoles": []any{}},
	} {
		if err := validateSiteConfigPatch(map[string]any{"jobs": good}); err != nil {
			t.Fatalf("rejected %#v: %v", good, err)
		}
	}

	for _, tc := range []struct {
		jobs any
		want string
	}{
		{"on", "jobs must be an object"},
		{map[string]any{"theme": "dark"}, `unknown jobs field "theme"`},
		{map[string]any{"extensionStores": []any{}}, "jobs.extensionStores must be an object"},
		{map[string]any{"extensionStores": map[string]any{"opera": ""}}, `unknown jobs.extensionStores field "opera"`},
		{map[string]any{"extensionStores": map[string]any{"edge": testChromeListing}}, "jobs.extensionStores.edge must be empty or an https link on microsoftedge.microsoft.com"},
		{map[string]any{"extensionStores": map[string]any{"chrome": "http://chromewebstore.google.com/detail/x"}}, "jobs.extensionStores.chrome"},
		{map[string]any{"extensionStores": map[string]any{"chrome": "javascript:alert(1)"}}, "jobs.extensionStores.chrome"},
		{map[string]any{"extensionStores": map[string]any{"chrome": "https://chromewebstore.google.com:8443/x"}}, "jobs.extensionStores.chrome"},
		{map[string]any{"extensionStores": map[string]any{"chrome": "https://chromewebstore.google.com/" + strings.Repeat("x", maxJobsStoreURL)}}, "jobs.extensionStores.chrome"},
		{map[string]any{"extensionStores": map[string]any{"firefox": 3}}, "jobs.extensionStores.firefox"},
		{map[string]any{"defaultView": "table"}, "jobs.defaultView must be list or grid"},
		{map[string]any{"defaultSort": "distance"}, "jobs.defaultSort must be one of fresh, relevance, posted, salary, ghost, company"},
		{map[string]any{"defaultSort": 1}, "jobs.defaultSort"},
		{map[string]any{"featuredRoles": "backend"}, "jobs.featuredRoles must be an array of role categories"},
		{map[string]any{"featuredRoles": []any{"other"}}, `jobs.featuredRoles items must be role categories like "backend"`},
		{map[string]any{"featuredRoles": []any{"Backend"}}, "jobs.featuredRoles items"},
		{map[string]any{"featuredRoles": []any{"ai", "ai"}}, `jobs.featuredRoles lists "ai" twice`},
	} {
		err := validateSiteConfigPatch(map[string]any{"jobs": tc.jobs})
		if err == nil || !strings.Contains(err.Error(), tc.want) {
			t.Fatalf("jobs %#v: err=%v, want it to mention %q", tc.jobs, err, tc.want)
		}
	}
}

// The board's categories, as embedded Jobs registers them (linear-job checks
// that its classifier registers exactly these).
var boardRoleCategories = []string{
	"software", "frontend", "backend", "fullstack", "mobile", "data", "ai",
	"devops", "security", "qa", "it_ops", "architect", "leadership",
}

func init() { jobcontract.RegisterRoleCategories(boardRoleCategories) }

// The featured-role check asks Jobs for its categories rather than keeping a
// copy, so a new category is accepted the day the board starts serving it.
func TestJobsFeaturedRolesFollowTheRegisteredCategories(t *testing.T) {
	ids := make([]any, 0, len(boardRoleCategories))
	for _, id := range boardRoleCategories {
		ids = append(ids, id)
	}
	if err := validateSiteConfigPatch(map[string]any{"jobs": map[string]any{"featuredRoles": ids}}); err != nil {
		t.Fatalf("every registered category should be featurable: %v", err)
	}
}

// A build without Jobs has no role categories, so no featured role is valid.
func TestJobsFeaturedRolesNeedJobs(t *testing.T) {
	jobcontract.RegisterRoleCategories(nil)
	t.Cleanup(func() { jobcontract.RegisterRoleCategories(boardRoleCategories) })
	err := validateSiteConfigPatch(map[string]any{"jobs": map[string]any{"featuredRoles": []any{"backend"}}})
	if err == nil || !strings.Contains(err.Error(), "jobs.featuredRoles items") {
		t.Fatalf("err=%v, want featured roles rejected without Jobs", err)
	}
}

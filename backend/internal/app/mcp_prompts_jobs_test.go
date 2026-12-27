//go:build jobs_embedded && !no_jobs

package app

import (
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/mcp"
	"github.com/LinearBits/linear-bits/shared/mcp/mcptest"
)

// Jobs prompts may name Learn tools, so only the whole catalog can check them.
func TestPlatformMCPJobsPromptsMatchTheCatalog(t *testing.T) {
	host, _ := promptTestHost()
	flags := host.flags.(featureflags.StaticGate)
	flags[featureflags.Jobs], flags[featureflags.JobsConnectors] = true, true
	host.jobs = newInventoryJobsBridge()
	cat := host.catalog(t.Context(), nil)
	for _, name := range []string{"prepare_for_role", "tailor_application", "recall_quiz", "overdue_invoices"} {
		if !slices.ContainsFunc(cat.Prompts, func(pr mcp.Prompt) bool { return pr.Name == name }) {
			t.Errorf("catalog has no %s", name)
		}
	}
	mcptest.CheckPrompts(t, cat.Tools, cat.Prompts)
}

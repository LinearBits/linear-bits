package server

import (
	"strings"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// jobsOwnedPrefixes are the routes Linear Jobs registers. The transport tables
// name them whether or not this binary embeds Jobs (-tags jobs_embedded), so a
// build without Jobs checks every other route and leaves these to the Jobs lane.
var jobsOwnedPrefixes = []string{
	"/api/resumes", "/api/extension/v1/", "/api/mail/inbound/", "/api/mcp",
	"/api/oauth/", "/api/telegram/", "/api/jobs/private-workspace/",
}

func jobsRouteUnlinked(path string) bool {
	if jobcontract.HasProvider() {
		return false
	}
	for _, prefix := range jobsOwnedPrefixes {
		if strings.HasPrefix(path, prefix) || path+"/" == prefix {
			return true
		}
	}
	return false
}

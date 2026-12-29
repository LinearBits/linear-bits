//go:build jobs_embedded && !no_jobs

package db

import "testing"

func TestEmbeddedJobsSeed(t *testing.T) {
	assertSQLAsset(t, "jobtrace", JobtraceSeedSQL, []byte("jobtrace_companies"))
}

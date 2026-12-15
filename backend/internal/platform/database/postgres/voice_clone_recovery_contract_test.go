package postgres

import (
	"strings"
	"testing"
)

func TestVoiceCleanupSelectsOnlyInterruptibleJobs(t *testing.T) {
	if !strings.Contains(listVoiceJobsForCleanup, "where jobs.status in ('queued', 'running')") {
		t.Fatal("voice cleanup must select queued and running jobs")
	}
	if strings.Contains(listVoiceJobsForCleanup, "'failed'") {
		t.Fatal("terminal failed jobs must not be selected for cleanup again")
	}
	if !strings.Contains(failInterruptedVoiceWork, "where status in ('queued', 'running')") {
		t.Fatal("interrupted voice work must transition queued and running jobs to failed")
	}
}

// Excluding 'failed' from interrupted-work recovery (above) is only correct
// because a separate path retries a failed job's on-disk cleanup instead —
// see cleanup_pending, migration 201. Without this, the previous test alone
// would let that retry path silently disappear again.
func TestVoiceCleanupRetriesFailedJobsPendingCleanup(t *testing.T) {
	if !strings.Contains(listFailedVoiceJobsPendingCleanup, "jobs.status = 'failed'") {
		t.Fatal("failed-job cleanup retry must select terminal failed jobs")
	}
	if !strings.Contains(listFailedVoiceJobsPendingCleanup, "jobs.cleanup_pending") {
		t.Fatal("failed-job cleanup retry must be scoped to jobs still flagged cleanup_pending")
	}
}

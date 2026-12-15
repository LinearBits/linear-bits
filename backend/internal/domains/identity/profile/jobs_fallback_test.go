package profile

import (
	"context"
	"slices"
	"strings"
	"testing"
)

// Without a plan, the Jobs block runs where linear-job's would: after
// identity and voice, before the stored-file index the résumés point at.
func TestEraseProfileDataRunsTheSchemaFallbackInTheJobsSlot(t *testing.T) {
	t.Parallel()
	rec := &erasureRecorder{catalog: stubCatalog{
		refTables: []string{"resumes"}, refColumns: []string{"owner_profile_id"}, refActions: []string{"c"},
	}}
	if err := testSchemaFallbackPlan(t).Erase(context.Background(), rec, "profile-1"); err != nil {
		t.Fatal(err)
	}
	position := func(fragment string) int {
		return slices.IndexFunc(rec.statements, func(stmt string) bool { return strings.Contains(stmt, fragment) })
	}
	resumes, files, voice := position("delete from linear_job.resumes"), position("delete from public.user_files"), position("public.voice_profiles")
	if resumes < 0 || voice < 0 || files < 0 || !(voice < resumes && resumes < files) {
		t.Fatalf("voice at %d, résumés at %d, stored files at %d; want voice, then résumés, then files", voice, resumes, files)
	}
}

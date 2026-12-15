package postgres

import (
	"strings"
	"testing"
)

func TestUpsertNoteRejectsStaleBody(t *testing.T) {
	for _, required := range []string{
		"when excluded.updated_at >= public.learning_notes.updated_at",
		"then excluded.body",
		"else public.learning_notes.body",
	} {
		if !strings.Contains(upsertNote, required) {
			t.Fatalf("note upsert is missing %q", required)
		}
	}
}

func TestInsertProblemAttemptAcceptsOnlyExactGlobalIDReplay(t *testing.T) {
	for _, required := range []string{
		"on conflict (id) do update",
		"problem_attempts.profile_id = excluded.profile_id",
		"problem_attempts.problem_id = excluded.problem_id",
		"problem_attempts.kind = excluded.kind",
		"problem_attempts.correct = excluded.correct",
		"problem_attempts.duration_ms is not distinct from excluded.duration_ms",
	} {
		if !strings.Contains(insertProblemAttempt, required) {
			t.Fatalf("problem-attempt replay is missing %q: %s", required, insertProblemAttempt)
		}
	}
}

// A sync DELETE must leave a delete record, or a device that still holds the
// row pushes it straight back (migration 354).
func TestSyncDeletesRecordTombstones(t *testing.T) {
	for name, query := range map[string]string{
		"note":  deleteNote,
		"draft": deleteCodeDraft,
		"read":  deleteLessonRead,
	} {
		for _, required := range []string{
			"insert into public.learning_sync_tombstones",
			"'" + name + "'",
			"greatest(public.learning_sync_tombstones.deleted_at, excluded.deleted_at)",
		} {
			if !strings.Contains(query, required) {
				t.Fatalf("%s delete is missing %q", name, required)
			}
		}
	}
}

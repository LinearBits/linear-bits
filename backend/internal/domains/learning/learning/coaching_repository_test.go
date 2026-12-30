//go:build integration

package learning

import (
	"context"
	"errors"
	"os"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestUpdateAssignmentSQLPersistsValidatedItemIDs(t *testing.T) {
	query := strings.ToLower(updateAssignmentSQL)
	if !strings.Contains(query, "item_ids = $4") ||
		!strings.Contains(query, "due_at = $5") ||
		!strings.Contains(query, "status = coalesce(nullif($6::text, ''), a.status)") {
		t.Fatalf("assignment update dropped or misbound an editable field: %s", updateAssignmentSQL)
	}
}

func TestCoachingRepositoryPagesByImmutableCreationOrderAndKeepsCancellation(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	insertProfile := func(name, role string) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ($1, false)
returning id::text`, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if role != "" {
			if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1::uuid, $2)`, id, role); err != nil {
				t.Fatal(err)
			}
		}
		return id
	}
	educatorID := insertProfile("Paging test educator", "editor")
	learnerID := insertProfile("Paging test learner", "")
	defer func() {
		_, _ = pool.Exec(
			context.Background(),
			`delete from identity.user_roles where user_id = any($1::uuid[])`,
			[]string{educatorID, learnerID},
		)
		_, _ = pool.Exec(
			context.Background(),
			`delete from identity.users where id = any($1::uuid[])`,
			[]string{educatorID, learnerID},
		)
	}()
	if _, err := pool.Exec(ctx, `
insert into learn.learning_coaching_shares
  (learner_profile_id, educator_profile_id, scopes, granted_at)
values ($1, $2, array['progress', 'notes'], now())`, learnerID, educatorID); err != nil {
		t.Fatal(err)
	}

	newIDs := func() []string {
		t.Helper()
		ids := make([]string, 3)
		for i := range ids {
			id, err := database.NewUUID()
			if err != nil {
				t.Fatal(err)
			}
			ids[i] = id
		}
		sort.Sort(sort.Reverse(sort.StringSlice(ids)))
		return ids
	}
	base := time.Date(2026, 8, 30, 12, 0, 0, 0, time.UTC)
	assignmentIDs := newIDs()
	statuses := []string{"cancelled", "assigned", "completed"}
	for i, id := range assignmentIDs {
		createdAt := base
		if i == 2 {
			createdAt = base.Add(-time.Hour)
		}
		if _, err := pool.Exec(ctx, `
insert into learn.learning_assignments (
  id, learner_profile_id, educator_profile_id, title, item_ids,
  due_at, status, created_at, updated_at
) values ($1, $2, $3, $4, array['two-sum'], $5, $6, $7, $7)`,
			id, learnerID, educatorID, "Assignment "+id,
			base.Add(time.Duration(2-i)*time.Hour), statuses[i], createdAt,
		); err != nil {
			t.Fatal(err)
		}
	}
	repository := TestRepository(database.NewDB(pool))
	firstAssignments, assignmentCursor, err := repository.ListLearnerAssignmentsPage(
		ctx, learnerID, nil, 2,
	)
	if err != nil {
		t.Fatal(err)
	}
	if len(firstAssignments) != 2 || assignmentCursor == nil ||
		firstAssignments[0].ID != assignmentIDs[0] ||
		firstAssignments[0].Status != "cancelled" ||
		firstAssignments[1].ID != assignmentIDs[1] {
		t.Fatalf("first assignment page=%+v cursor=%+v", firstAssignments, assignmentCursor)
	}
	if _, err := pool.Exec(ctx, `
update learn.learning_assignments
set status = 'assigned', due_at = $2, updated_at = now()
where id = $1`, assignmentIDs[2], base.Add(-24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	newAssignmentID, err := database.NewUUID()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.learning_assignments (
  id, learner_profile_id, educator_profile_id, title, item_ids,
  status, created_at, updated_at
) values ($1, $2, $3, 'New snapshot assignment', array['two-sum'], 'assigned', $4, $4)`,
		newAssignmentID, learnerID, educatorID, base.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	secondAssignments, nextAssignmentCursor, err := repository.ListLearnerAssignmentsPage(
		ctx, learnerID, assignmentCursor, 2,
	)
	if err != nil {
		t.Fatal(err)
	}
	if len(secondAssignments) != 1 || secondAssignments[0].ID != assignmentIDs[2] ||
		nextAssignmentCursor != nil {
		t.Fatalf("second assignment page=%+v cursor=%+v", secondAssignments, nextAssignmentCursor)
	}

	noteIDs := newIDs()
	for i, id := range noteIDs {
		createdAt := base
		if i == 2 {
			createdAt = base.Add(-time.Hour)
		}
		updatedAt := base.Add(time.Duration(i) * time.Hour)
		if _, err := pool.Exec(ctx, `
insert into learn.learning_coaching_notes (
  id, learner_profile_id, educator_profile_id, body, created_at, updated_at
) values ($1, $2, $3, $4, $5, $6)`,
			id, learnerID, educatorID, "Note "+id, createdAt, updatedAt,
		); err != nil {
			t.Fatal(err)
		}
	}
	firstNotes, noteCursor, err := repository.listCoachingNotesPage(
		ctx, educatorID, learnerID, nil, 2,
	)
	if err != nil {
		t.Fatal(err)
	}
	if len(firstNotes) != 2 || noteCursor == nil ||
		firstNotes[0].ID != noteIDs[0] || firstNotes[1].ID != noteIDs[1] {
		t.Fatalf("first note page=%+v cursor=%+v", firstNotes, noteCursor)
	}
	if _, err := pool.Exec(ctx, `
update learn.learning_coaching_notes
set updated_at = $2
where id = $1`, noteIDs[2], base.Add(24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	newNoteID, err := database.NewUUID()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.learning_coaching_notes (
  id, learner_profile_id, educator_profile_id, body, created_at, updated_at
) values ($1, $2, $3, 'New snapshot note', $4, $4)`,
		newNoteID, learnerID, educatorID, base.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	secondNotes, nextNoteCursor, err := repository.listCoachingNotesPage(
		ctx, educatorID, learnerID, noteCursor, 2,
	)
	if err != nil {
		t.Fatal(err)
	}
	if len(secondNotes) != 1 || secondNotes[0].ID != noteIDs[2] || nextNoteCursor != nil {
		t.Fatalf("second note page=%+v cursor=%+v", secondNotes, nextNoteCursor)
	}
}

func TestEducatorRepositoryRequiresSharedScopes(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	insertProfile := func(name, role string) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ($1, false)
returning id::text`, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if role != "" {
			if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role)
values ($1::uuid, $2)`, id, role); err != nil {
				t.Fatal(err)
			}
		}
		return id
	}
	educatorID := insertProfile("Consent test educator", "editor")
	sharedID := insertProfile("Shared learner", "")
	unsharedID := insertProfile("Unshared learner", "")
	defer func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from learn.learning_coaching_shares where educator_profile_id = $1::uuid`, educatorID)
		_, _ = pool.Exec(bg, `delete from identity.user_roles where user_id = any($1::uuid[])`, []string{educatorID, sharedID, unsharedID})
		_, _ = pool.Exec(bg, `delete from identity.users where id = any($1::uuid[])`, []string{educatorID, sharedID, unsharedID})
	}()
	if _, err := pool.Exec(ctx, `
insert into learn.learning_coaching_shares
  (learner_profile_id, educator_profile_id, scopes, granted_at)
values ($1, $2, array['assignments', 'notes'], now())`, sharedID, educatorID); err != nil {
		t.Fatal(err)
	}

	repository := TestRepository(database.NewDB(pool))
	learners, err := repository.ListEducatorLearners(ctx, educatorID, 20)
	if err != nil {
		t.Fatal(err)
	}
	if len(learners) != 1 || learners[0].ID != sharedID {
		t.Fatalf("educator learner discovery = %+v", learners)
	}
	if _, err := repository.CreateAssignment(ctx, educatorID, AssignmentInput{
		LearnerID: unsharedID, Title: "Must not be created",
		ItemIDs: []string{"two-sum"}, Status: "assigned",
	}); !errors.Is(err, ErrCoachingConsentRequired) {
		t.Fatalf("unshared assignment error = %v", err)
	}
	assignment, err := repository.CreateAssignment(ctx, educatorID, AssignmentInput{
		LearnerID: sharedID, Title: "Shared practice",
		ItemIDs: []string{"two-sum"}, Status: "assigned",
	})
	if err != nil {
		t.Fatal(err)
	}
	if assignment.LearnerID != sharedID {
		t.Fatalf("assignment learner = %q", assignment.LearnerID)
	}
	assignment, err = repository.UpdateAssignment(ctx, educatorID, assignment.ID, AssignmentInput{
		Title: "Revised practice", ItemIDs: []string{"three-sum"}, Status: "in_progress",
	})
	if err != nil {
		t.Fatal(err)
	}
	if assignment.Title != "Revised practice" || assignment.Status != "in_progress" ||
		len(assignment.ItemIDs) != 1 || assignment.ItemIDs[0] != "three-sum" {
		t.Fatalf("updated assignment = %+v", assignment)
	}
	note, err := repository.CreateCoachingNote(ctx, educatorID, sharedID, "Private note")
	if err != nil || note == nil || note.Body != "Private note" {
		t.Fatalf("created note=%+v err=%v", note, err)
	}
	detail, err := repository.GetEducatorLearner(ctx, educatorID, sharedID)
	if err != nil || detail == nil || len(detail.Assignments) != 1 || len(detail.CoachingNotes) != 1 ||
		detail.Snapshot == nil || len(detail.Snapshot.CompletedItemIDs) != 0 {
		t.Fatalf("assignment-and-notes detail=%+v err=%v", detail, err)
	}
	if _, err := pool.Exec(ctx, `
update learn.learning_coaching_shares
set scopes = '{}', granted_at = null, updated_at = now()
where learner_profile_id = $1 and educator_profile_id = $2`, sharedID, educatorID); err != nil {
		t.Fatal(err)
	}
	if _, err := repository.GetEducatorLearner(ctx, educatorID, sharedID); !errors.Is(err, ErrCoachingConsentRequired) {
		t.Fatalf("revoked learner detail error = %v", err)
	}
	if _, err := repository.UpdateAssignment(ctx, educatorID, assignment.ID, AssignmentInput{
		Title: "Must not update", ItemIDs: []string{"two-sum"}, Status: "assigned",
	}); !errors.Is(err, ErrCoachingConsentRequired) {
		t.Fatalf("revoked assignment update error = %v", err)
	}
	if _, err := repository.CreateCoachingNote(ctx, educatorID, sharedID, "Must not create"); !errors.Is(err, ErrCoachingConsentRequired) {
		t.Fatalf("revoked note creation error = %v", err)
	}
	if deleted, err := repository.DeleteCoachingNote(ctx, educatorID, note.ID); err != nil || deleted {
		t.Fatalf("revoked note deletion: deleted=%v err=%v", deleted, err)
	}
}

func TestRevokeCoachingShareSurvivesEducatorDemotion(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var educatorID, learnerID string
	if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ('Demoted educator', false) returning id::text`).Scan(&educatorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1::uuid, 'editor')`, educatorID); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ('Revoking learner', false) returning id::text`).Scan(&learnerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(),
			`delete from identity.user_roles where user_id = any($1::uuid[])`, []string{educatorID, learnerID})
		_, _ = pool.Exec(context.Background(),
			`delete from identity.users where id = any($1::uuid[])`, []string{educatorID, learnerID})
	}()
	repository := TestRepository(database.NewDB(pool))
	if _, err := repository.SaveCoachingShare(ctx, learnerID, educatorID, []string{"assignments", "notes"}); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, educatorID); err != nil {
		t.Fatal(err)
	}
	if _, err := repository.SaveCoachingShare(ctx, learnerID, educatorID, []string{"notes"}); !errors.Is(err, ErrEducatorNotEligible) {
		t.Fatalf("granting to a demoted educator: err = %v", err)
	}
	revoked, err := repository.SaveCoachingShare(ctx, learnerID, educatorID, []string{})
	if err != nil {
		t.Fatalf("revoking a demoted educator's share: %v", err)
	}
	if len(revoked.Scopes) != 0 || revoked.GrantedAt != nil {
		t.Fatalf("revoked share = %+v", revoked)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'editor') on conflict (user_id) do update set role = 'editor'`, educatorID); err != nil {
		t.Fatal(err)
	}
	if _, err := repository.GetEducatorLearner(ctx, educatorID, learnerID); !errors.Is(err, ErrCoachingConsentRequired) {
		t.Fatalf("re-promoted educator read a revoked learner: err = %v", err)
	}
}

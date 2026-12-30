package learning

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestMistakeJournalConcurrentEditsPreserveReviews(t *testing.T) {
	pool := openLearningLogicTestPool(t)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	owner, id := uuid.NewString(), uuid.NewString()
	if _, err := pool.Exec(ctx, `insert into identity.users(id) values ($1)`, owner); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id=$1`, owner)
	}()
	if _, err := pool.Exec(ctx, `insert into learn.learning_mistake_journal(id,profile_id,title,source_kind,root_cause,confidence,next_review_at) values ($1,$2,'Review test','problem','other',3,now())`, id, owner); err != nil {
		t.Fatal(err)
	}
	repo := TestRepository(database.NewDB(pool))
	lock, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = lock.Rollback(context.Background()) }()
	if _, err := lock.Exec(ctx, `select id from learn.learning_mistake_journal where id=$1 for update`, id); err != nil {
		t.Fatal(err)
	}
	results := make(chan error, 8)
	for i := 0; i < 8; i++ {
		go func(i int) {
			note := "Edited takeaway"
			_, err := repo.UpdateMistakeEntry(ctx, owner, id, &note, nil, nil, i < 4, false, false, time.Now())
			results <- err
		}(i)
	}
	for {
		var waiting int
		err := pool.QueryRow(ctx, `select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%learning_mistake_journal%'`).Scan(&waiting)
		if err != nil {
			t.Fatal(err)
		}
		if waiting >= 8 {
			break
		}
		select {
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-time.After(10 * time.Millisecond):
		}
	}
	if err := lock.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 8; i++ {
		if err := <-results; err != nil {
			t.Fatal(err)
		}
	}
	var count int
	if err := pool.QueryRow(ctx, `select review_count from learn.learning_mistake_journal where id=$1`, id).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 4 {
		t.Fatalf("review count=%d, want 4", count)
	}
}

func TestMistakeJournalRejectsTrailingJSON(t *testing.T) {
	store := &commercialLearningFakeStore{}
	h := NewHandler(store, freeAuth())
	for _, method := range []string{"POST", "PATCH"} {
		req := httptest.NewRequest(method, "/api/learning/mistake-journal", strings.NewReader(`{"title":"Do not save","advanceReview":true} {}`))
		req.SetPathValue("id", uuid.NewString())
		rec := httptest.NewRecorder()
		if method == "POST" {
			h.handleCreateMistakeJournal(rec, req)
		} else {
			h.handleUpdateMistakeJournal(rec, req)
		}
		if rec.Code != 400 || len(store.mistakes) != 0 {
			t.Fatalf("%s status=%d entries=%d", method, rec.Code, len(store.mistakes))
		}
	}
}

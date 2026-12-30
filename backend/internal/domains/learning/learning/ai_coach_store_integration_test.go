//go:build integration

package learning

import (
	"context"
	"encoding/json"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

func TestAICoachRepositoryPostgresRoundtrip(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	defer pool.Close()

	repo := TestRepository(database.NewDB(pool))
	profileID := "22222222-2222-4222-8222-222222222222"

	thread, err := repo.CreateAICoachThread(ctx, profileID, "", "jobs", nil, json.RawMessage(`{"page":"pipeline"}`))
	if err != nil {
		t.Fatalf("CreateAICoachThread: %v", err)
	}
	if thread.Title != "New conversation" || thread.ContextKind != "jobs" {
		t.Fatalf("unexpected thread: %+v", thread)
	}

	pending := &LearningAIPendingToolConfirmation{
		Kind:          "tool",
		ToolCallID:    "call_1",
		Source:        "linearbits",
		ServerName:    "LinearBits",
		Name:          "create_study_plan",
		QualifiedName: "linearbits__create_study_plan",
		Arguments:     json.RawMessage(`{"title":"DP"}`),
	}
	msgs, updated, err := repo.AppendAICoachMessages(ctx, profileID, thread.ID, []AICoachMessageInput{
		{Role: "user", Content: "Make a DP study plan"},
		{
			Role: "assistant",
			ToolCalls: []resumeopenai.ToolCall{
				{ID: "call_1", Name: "linearbits__create_study_plan", Arguments: json.RawMessage(`{"title":"DP"}`)},
			},
			Provider: "anthropic",
			Model:    "claude-sonnet-4-6",
		},
	}, pending, true, "Make a DP study plan")
	if err != nil {
		t.Fatalf("AppendAICoachMessages: %v", err)
	}
	if len(msgs) != 2 || updated.PendingConfirmation == nil || updated.Title != "Make a DP study plan" {
		t.Fatalf("unexpected append result: msgs=%d updated=%+v", len(msgs), updated)
	}

	// Verify ownership isolation: wrong profile must not read or delete.
	otherThread, _, err := repo.GetAICoachThread(ctx, "33333333-3333-4333-8333-333333333333", thread.ID)
	if err != nil || otherThread != nil {
		t.Fatalf("expected ownership isolation, got thread=%+v err=%v", otherThread, err)
	}

	loaded, loadedMsgs, err := repo.GetAICoachThread(ctx, profileID, thread.ID)
	if err != nil || loaded == nil || len(loadedMsgs) != 2 || loaded.PendingConfirmation == nil {
		t.Fatalf("GetAICoachThread failed: loaded=%+v msgs=%d err=%v", loaded, len(loadedMsgs), err)
	}

	// Delete cascades messages.
	deleted, err := repo.DeleteAICoachThread(ctx, profileID, thread.ID)
	if err != nil || !deleted {
		t.Fatalf("DeleteAICoachThread failed: deleted=%v err=%v", deleted, err)
	}
	var count int
	if err := pool.QueryRow(ctx, `select count(*) from learn.ai_coach_messages where thread_id = $1`, thread.ID).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 0 {
		t.Fatalf("expected cascaded message delete, got %d remaining", count)
	}
}

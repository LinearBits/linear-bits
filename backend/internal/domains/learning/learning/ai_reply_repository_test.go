//go:build integration

package learning

import (
	"context"
	"errors"
	"os"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

type blockingSharedProvider struct {
	model   string
	calls   atomic.Int32
	started chan struct{}
	release chan struct{}
}

func (p *blockingSharedProvider) Bind(context.Context, string) (LearningAIProvider, learningAIProviderIdentity, error) {
	return p, learningAIProviderIdentity{Provider: "openai", Model: p.model}, nil
}

func (p *blockingSharedProvider) Generate(context.Context, LearningAIProviderRequest) (LearningAIProviderResult, error) {
	if p.calls.Add(1) == 1 {
		close(p.started)
		<-p.release
	}
	return LearningAIProviderResult{Text: "Test one invariant on a small example.", Provider: "openai"}, nil
}

func TestLearningAIReplyPersistenceOwnershipAndInvalidation(t *testing.T) {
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
	var ownerA, ownerB string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('AI reply owner A', false) returning id::text`).Scan(&ownerA); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('AI reply owner B', false) returning id::text`).Scan(&ownerB); err != nil {
		t.Fatal(err)
	}
	model := "gpt-test-" + ownerA
	defer removeSharedRepliesForTest(t, pool, model)
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = any($1::uuid[])`, []string{ownerA, ownerB})
	}()

	provider := &replyCacheProvider{
		text:     "Trace the invariant on one small example.",
		identity: learningAIProviderIdentity{Provider: "openai", Model: model},
	}
	repo := NewRepository(database.NewDB(pool))
	gateway := NewSafeLearningAIGateway(provider, 3)
	gateway.SetSafetyStore(repo)
	first, err := gateway.Generate(ctx, cacheTestRequest(ownerA, "saved-first", "concept_explanation", "published v1"))
	if err != nil || first.Fallback || first.HistoryID == "" || provider.calls != 1 {
		t.Fatalf("fresh response=%+v calls=%d err=%v", first, provider.calls, err)
	}
	replayed, err := gateway.Generate(ctx, cacheTestRequest(ownerA, "saved-second", "concept_explanation", "published v1"))
	if err != nil || replayed.CacheSource != "account" || provider.calls != 1 || replayed.QuotaRemaining != first.QuotaRemaining {
		t.Fatalf("account replay=%+v calls=%d err=%v", replayed, provider.calls, err)
	}
	_, err = gateway.Generate(ctx, cacheTestRequest(ownerA, "saved-second", "concept_explanation", "published v1"))
	if !errors.Is(err, ErrLearningAIRequestDuplicate) || provider.calls != 1 {
		t.Fatalf("duplicate cached id err=%v calls=%d", err, provider.calls)
	}
	shared, err := gateway.Generate(ctx, cacheTestRequest(ownerB, "shared-third", "concept_explanation", "published v1"))
	if err != nil || shared.CacheSource != "shared" || provider.calls != 1 || shared.HistoryID == first.HistoryID {
		t.Fatalf("shared replay=%+v calls=%d err=%v", shared, provider.calls, err)
	}
	currentHash := learningAIContentHash(sanitizeCitations(
		cacheTestRequest(ownerA, "hash", "concept_explanation", "published v1").Grounding,
	))
	entriesA, err := repo.ListLearningAIHistory(ctx, ownerA, "two-sum", currentHash, LearningAIPolicyVersion, learningAIPolicyHash(), 20)
	if err != nil || len(entriesA) != 1 || entriesA[0].ID != first.HistoryID {
		t.Fatalf("owner A history=%+v err=%v", entriesA, err)
	}
	entriesB, err := repo.ListLearningAIHistory(ctx, ownerB, "two-sum", currentHash, LearningAIPolicyVersion, learningAIPolicyHash(), 20)
	if err != nil || len(entriesB) != 1 || entriesB[0].ID != shared.HistoryID {
		t.Fatalf("owner B history=%+v err=%v", entriesB, err)
	}
	staleHash := learningAIContentHash(sanitizeCitations(
		cacheTestRequest(ownerA, "hash", "concept_explanation", "published v2").Grounding,
	))
	stale, err := repo.ListLearningAIHistory(ctx, ownerA, "two-sum", staleHash, LearningAIPolicyVersion, learningAIPolicyHash(), 20)
	if err != nil || len(stale) != 0 {
		t.Fatalf("stale content history=%+v err=%v", stale, err)
	}
	stale, err = repo.ListLearningAIHistory(ctx, ownerA, "two-sum", currentHash, "future-policy", learningAIPolicyHash(), 20)
	if err != nil || len(stale) != 0 {
		t.Fatalf("stale policy history=%+v err=%v", stale, err)
	}
	otherPolicyHash := learningAIPolicyHash()
	otherPolicyHash[0] ^= 0xff
	stale, err = repo.ListLearningAIHistory(ctx, ownerA, "two-sum", currentHash, LearningAIPolicyVersion, otherPolicyHash, 20)
	if err != nil || len(stale) != 0 {
		t.Fatalf("stale policy text history=%+v err=%v", stale, err)
	}
	if err := repo.DeleteLearningAIHistory(ctx, ownerB, first.HistoryID); err != nil {
		t.Fatal(err)
	}
	entriesA, err = repo.ListLearningAIHistory(ctx, ownerA, "two-sum", currentHash, LearningAIPolicyVersion, learningAIPolicyHash(), 20)
	if err != nil || len(entriesA) != 1 {
		t.Fatalf("cross-account deletion changed owner A history=%+v err=%v", entriesA, err)
	}
	if err := repo.ClearLearningAIHistory(ctx, ownerA); err != nil {
		t.Fatal(err)
	}
	entriesA, err = repo.ListLearningAIHistory(ctx, ownerA, "two-sum", currentHash, LearningAIPolicyVersion, learningAIPolicyHash(), 20)
	if err != nil || len(entriesA) != 0 {
		t.Fatalf("clear owner A history=%+v err=%v", entriesA, err)
	}
	entriesB, err = repo.ListLearningAIHistory(ctx, ownerB, "two-sum", currentHash, LearningAIPolicyVersion, learningAIPolicyHash(), 20)
	if err != nil || len(entriesB) != 1 {
		t.Fatalf("clear owner A changed owner B history=%+v err=%v", entriesB, err)
	}
}

func TestLearningAISavedHintReplaysAfterDurableProgression(t *testing.T) {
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
	var owner string
	if err := pool.QueryRow(ctx, `insert into public.profiles (display_name, is_anonymous)
values ('AI hint owner', false) returning id::text`).Scan(&owner); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, owner)
	}()
	provider := &replyCacheProvider{
		text:     "Check the pair invariant on one input.",
		identity: learningAIProviderIdentity{Provider: "openai", Model: "gpt-test"},
	}
	repo := NewRepository(database.NewDB(pool))
	gateway := NewSafeLearningAIGateway(provider, 3)
	gateway.SetSafetyStore(repo)
	first := cacheTestRequest(owner, "hint-one", "socratic_hint", "published")
	first.HintLevel = 1
	initial, err := gateway.Generate(ctx, first)
	if err != nil || initial.HistoryID == "" || provider.calls != 1 {
		t.Fatalf("hint one=%+v calls=%d err=%v", initial, provider.calls, err)
	}
	second := first
	second.RequestID, second.HintLevel = "hint-two", 2
	advanced, err := gateway.Generate(ctx, second)
	if err != nil || advanced.HistoryID == "" || provider.calls != 2 {
		t.Fatalf("hint two=%+v calls=%d err=%v", advanced, provider.calls, err)
	}
	restarted := NewSafeLearningAIGateway(provider, 3)
	restarted.SetSafetyStore(repo)
	replay := first
	replay.RequestID = "hint-one-replay"
	recalled, err := restarted.Generate(ctx, replay)
	if err != nil || recalled.CacheSource != "account" || recalled.HistoryID != initial.HistoryID ||
		recalled.QuotaRemaining != advanced.QuotaRemaining || provider.calls != 2 {
		t.Fatalf("recalled hint=%+v calls=%d err=%v", recalled, provider.calls, err)
	}
	hash := learningAIContentHash(sanitizeCitations(first.Grounding))
	entries, err := repo.ListLearningAIHistory(ctx, owner, first.ItemID, hash, LearningAIPolicyVersion, learningAIPolicyHash(), 20)
	if err != nil || len(entries) != 2 || entries[0].HintLevel != 2 || entries[1].HintLevel != 1 {
		t.Fatalf("hint history=%+v err=%v", entries, err)
	}
}

func TestLearningAIConcurrentSharedMissUsesOneProviderCall(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var ownerA, ownerB string
	for _, owner := range []*string{&ownerA, &ownerB} {
		if err := pool.QueryRow(ctx, `insert into public.profiles (display_name, is_anonymous)
values ('AI shared lease owner', false) returning id::text`).Scan(owner); err != nil {
			t.Fatal(err)
		}
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = any($1::uuid[])`, []string{ownerA, ownerB})
	}()
	model := "gpt-test-" + ownerA
	defer removeSharedRepliesForTest(t, pool, model)
	provider := &blockingSharedProvider{model: model, started: make(chan struct{}), release: make(chan struct{})}
	released := false
	defer func() {
		if !released {
			close(provider.release)
		}
	}()
	repoA := NewRepository(database.NewDB(pool))
	repoB := NewRepository(database.NewDB(pool))
	firstGateway := NewSafeLearningAIGateway(provider, 3)
	firstGateway.SetSafetyStore(repoA)
	secondGateway := NewSafeLearningAIGateway(provider, 3)
	secondGateway.SetSafetyStore(repoB)
	type result struct {
		response LearningAIResponse
		err      error
	}
	firstResult := make(chan result, 1)
	secondResult := make(chan result, 1)
	go func() {
		response, err := firstGateway.Generate(ctx, cacheTestRequest(ownerA, "concurrent-a", "concept_explanation", "concurrent published content"))
		firstResult <- result{response, err}
	}()
	select {
	case <-provider.started:
	case <-ctx.Done():
		t.Fatal("first provider call did not start")
	}
	go func() {
		response, err := secondGateway.Generate(ctx, cacheTestRequest(ownerB, "concurrent-b", "concept_explanation", "concurrent published content"))
		secondResult <- result{response, err}
	}()
	select {
	case second := <-secondResult:
		t.Fatalf("second request completed before shared fill: %+v", second)
	case <-time.After(100 * time.Millisecond):
	}
	close(provider.release)
	released = true
	first := <-firstResult
	second := <-secondResult
	if first.err != nil || second.err != nil || second.response.CacheSource != "shared" ||
		provider.calls.Load() != 1 || second.response.HistoryID == first.response.HistoryID {
		t.Fatalf("first=%+v second=%+v calls=%d", first, second, provider.calls.Load())
	}
}

func removeSharedRepliesForTest(t *testing.T, pool *pgxpool.Pool, model string) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), `delete from public.learning_ai_shared_replies where model = $1`, model); err != nil {
		t.Errorf("remove shared replies for test model: %v", err)
	}
}

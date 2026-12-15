package learning

import (
	"context"
	"encoding/hex"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
)

type replyCacheProvider struct {
	text     string
	byok     bool
	calls    int
	identity learningAIProviderIdentity
}

func (p *replyCacheProvider) Bind(context.Context, string) (LearningAIProvider, learningAIProviderIdentity, error) {
	identity := p.identity
	identity.BYOK = p.byok
	return p, identity, nil
}

func (p *replyCacheProvider) Generate(context.Context, LearningAIProviderRequest) (LearningAIProviderResult, error) {
	p.calls++
	if p.text == "" {
		return LearningAIProviderResult{}, errors.New("provider unavailable")
	}
	return LearningAIProviderResult{Text: p.text, Provider: p.identity.Provider}, nil
}

type replyCacheStore struct {
	accounts     map[string]learningAIStoredReply
	shared       map[string]learningAIStoredReply
	reservations map[string]int
	audits       []LearningAIAuditRecord
}

func newReplyCacheStore() *replyCacheStore {
	return &replyCacheStore{
		accounts:     map[string]learningAIStoredReply{},
		shared:       map[string]learningAIStoredReply{},
		reservations: map[string]int{},
	}
}

func cacheMapKey(owner string, key [32]byte) string { return owner + ":" + hex.EncodeToString(key[:]) }

func (s *replyCacheStore) LookupLearningAIReply(
	_ context.Context, owner string, key [32]byte, shared bool,
) (learningAIStoredReply, string, bool, error) {
	if reply, ok := s.accounts[cacheMapKey(owner, key)]; ok {
		return reply, "account", true, nil
	}
	if shared {
		if reply, ok := s.shared[cacheMapKey("", key)]; ok {
			return reply, "shared", true, nil
		}
	}
	return learningAIStoredReply{}, "", false, nil
}

func (s *replyCacheStore) SaveLearningAIReply(
	_ context.Context, reply learningAIStoredReply, shared bool,
) error {
	s.accounts[cacheMapKey(reply.OwnerID, reply.Key)] = reply
	if shared {
		if _, exists := s.shared[cacheMapKey("", reply.Key)]; !exists {
			s.shared[cacheMapKey("", reply.Key)] = reply
		}
	}
	return nil
}

func (s *replyCacheStore) RemainingLearningAIQuota(
	_ context.Context, owner string, _ time.Time, limit int,
) (int, error) {
	return max(limit-s.reservations[owner], 0), nil
}

func (s *replyCacheStore) ReserveLearningAIRequest(
	_ context.Context, record LearningAIAuditRecord, limit int,
) (int, bool, error) {
	if s.reservations[record.OwnerID] >= limit {
		return 0, false, nil
	}
	s.reservations[record.OwnerID]++
	return limit - s.reservations[record.OwnerID], true, nil
}

func (s *replyCacheStore) RecordLearningAIAudit(_ context.Context, record LearningAIAuditRecord) error {
	s.audits = append(s.audits, record)
	return nil
}

func (s *replyCacheStore) FinalizeLearningAISuccess(_ context.Context, record LearningAIAuditRecord) error {
	s.audits = append(s.audits, record)
	if record.SavedReply != nil {
		return s.SaveLearningAIReply(context.Background(), *record.SavedReply, record.ShareReply)
	}
	return nil
}

func (s *replyCacheStore) FinalizeLearningAICacheHit(ctx context.Context, record LearningAIAuditRecord) error {
	for _, prior := range s.audits {
		if prior.OwnerID == record.OwnerID && prior.RequestID == record.RequestID {
			return ErrLearningAIRequestDuplicate
		}
	}
	s.audits = append(s.audits, record)
	if record.SavedReply != nil {
		return s.SaveLearningAIReply(ctx, *record.SavedReply, false)
	}
	return nil
}

func cacheTestRequest(owner, id, mode, source string) LearningAIRequest {
	return LearningAIRequest{
		RequestID: id, OwnerID: owner, OptIn: true, Mode: mode, ItemID: "two-sum",
		Grounding: []LearningAICitation{{ID: "two-sum", Title: "Two Sum", Text: source}},
	}
}

func TestLearningAIStaticCacheReplaysWithoutProviderOrQuota(t *testing.T) {
	provider := &replyCacheProvider{
		text:     "Explain the invariant and test it on one example.",
		identity: learningAIProviderIdentity{Provider: "openai", Model: "gpt-test"},
	}
	store := newReplyCacheStore()
	gateway := NewSafeLearningAIGateway(provider, 3)
	gateway.SetSafetyStore(store)
	first, err := gateway.Generate(context.Background(), cacheTestRequest("learner-a", "first", "concept_explanation", "published v1"))
	if err != nil || first.HistoryID == "" || first.CacheSource != "" || provider.calls != 1 || store.reservations["learner-a"] != 1 {
		t.Fatalf("fresh answer=%+v calls=%d reservations=%v err=%v", first, provider.calls, store.reservations, err)
	}
	second, err := gateway.Generate(context.Background(), cacheTestRequest("learner-a", "second", "concept_explanation", "published v1"))
	if err != nil || second.CacheSource != "account" || second.HistoryID != first.HistoryID || provider.calls != 1 || store.reservations["learner-a"] != 1 {
		t.Fatalf("account replay=%+v calls=%d reservations=%v err=%v", second, provider.calls, store.reservations, err)
	}
	third, err := gateway.Generate(context.Background(), cacheTestRequest("learner-b", "third", "concept_explanation", "published v1"))
	if err != nil || third.CacheSource != "shared" || third.HistoryID == first.HistoryID || provider.calls != 1 || store.reservations["learner-b"] != 0 {
		t.Fatalf("shared replay=%+v calls=%d reservations=%v err=%v", third, provider.calls, store.reservations, err)
	}
	if _, ok := store.accounts[cacheMapKey("learner-b", learningAIReplyMetadataFor(
		cacheTestRequest("learner-b", "third", "concept_explanation", "published v1"),
		[]LearningAICitation{{ID: "two-sum", Title: "Two Sum", Text: "published v1"}},
		provider.identity,
	).Key)]; !ok {
		t.Fatal("shared replay did not create account-owned history")
	}
	changed, err := gateway.Generate(context.Background(), cacheTestRequest("learner-b", "changed", "concept_explanation", "published v2"))
	if err != nil || changed.CacheSource != "" || provider.calls != 2 || store.reservations["learner-b"] != 1 {
		t.Fatalf("content invalidation=%+v calls=%d reservations=%v err=%v", changed, provider.calls, store.reservations, err)
	}
}

func TestLearningAICachedReplyRejectsReusedRequestID(t *testing.T) {
	provider := &replyCacheProvider{
		text:     "Use the invariant to test one small example.",
		identity: learningAIProviderIdentity{Provider: "openai", Model: "gpt-test"},
	}
	store := newReplyCacheStore()
	gateway := NewSafeLearningAIGateway(provider, 3)
	gateway.SetSafetyStore(store)
	first := cacheTestRequest("learner-a", "same-id", "concept_explanation", "published")
	if _, err := gateway.Generate(context.Background(), first); err != nil {
		t.Fatal(err)
	}
	_, err := gateway.Generate(context.Background(), first)
	if !errors.Is(err, ErrLearningAIRequestDuplicate) || provider.calls != 1 || store.reservations["learner-a"] != 1 {
		t.Fatalf("duplicate cached request err=%v calls=%d reservations=%v", err, provider.calls, store.reservations)
	}
}

func TestLearningAIPrivateCacheIsolatedAndRefreshConsumesQuota(t *testing.T) {
	provider := &replyCacheProvider{
		text: "Trace the first divergent state.", byok: true,
		identity: learningAIProviderIdentity{Provider: "openai", Model: "gpt-test"},
	}
	store := newReplyCacheStore()
	gateway := NewSafeLearningAIGateway(provider, 3)
	gateway.SetSafetyStore(store)
	first := cacheTestRequest("learner-a", "first", "debug_strategy", "published")
	first.Prompt = "2 of 4 passed"
	answer, err := gateway.Generate(context.Background(), first)
	if err != nil || answer.CacheSource != "" {
		t.Fatalf("fresh private answer=%+v err=%v", answer, err)
	}
	second := first
	second.RequestID = "second"
	replayed, err := gateway.Generate(context.Background(), second)
	if err != nil || replayed.CacheSource != "account" || provider.calls != 1 {
		t.Fatalf("private replay=%+v calls=%d err=%v", replayed, provider.calls, err)
	}
	other := first
	other.OwnerID, other.RequestID = "learner-b", "other"
	otherReply, err := gateway.Generate(context.Background(), other)
	if err != nil || otherReply.CacheSource != "" || provider.calls != 2 {
		t.Fatalf("BYOK isolation=%+v calls=%d err=%v", otherReply, provider.calls, err)
	}
	refresh := second
	refresh.RequestID, refresh.ForceRefresh = "refresh", true
	refreshed, err := gateway.Generate(context.Background(), refresh)
	if err != nil || refreshed.CacheSource != "" || provider.calls != 3 || store.reservations["learner-a"] != 2 {
		t.Fatalf("forced refresh=%+v calls=%d reservations=%v err=%v", refreshed, provider.calls, store.reservations, err)
	}
}

func TestLearningAIWithheldAndFailedRepliesAreNotCached(t *testing.T) {
	provider := &replyCacheProvider{
		text:     "The final answer is 42. Return 42 directly.",
		identity: learningAIProviderIdentity{Provider: "openai", Model: "gpt-test"},
	}
	store := newReplyCacheStore()
	gateway := NewSafeLearningAIGateway(provider, 3)
	gateway.SetSafetyStore(store)
	reply, err := gateway.Generate(context.Background(), cacheTestRequest("learner-a", "withheld", "concept_explanation", "published"))
	if err != nil || !reply.Fallback || len(store.accounts) != 0 || len(store.shared) != 0 {
		t.Fatalf("withheld=%+v account=%d shared=%d err=%v", reply, len(store.accounts), len(store.shared), err)
	}
	provider.text = ""
	reply, err = gateway.Generate(context.Background(), cacheTestRequest("learner-a", "failed", "concept_explanation", "published"))
	if err != nil || !reply.Fallback || len(store.accounts) != 0 || len(store.shared) != 0 || provider.calls != 2 {
		t.Fatalf("provider failure=%+v calls=%d err=%v", reply, provider.calls, err)
	}
}

func TestLearningAIReplyKeyIncludesPolicyInputAndScope(t *testing.T) {
	first := cacheTestRequest("learner-a", "first", "concept_explanation", "published")
	citations := sanitizeCitations(first.Grounding)
	shared := learningAIProviderIdentity{Provider: "openai", Model: "gpt-a"}
	key := learningAIReplyMetadataFor(first, citations, shared).Key
	other := first
	other.OwnerID = "learner-b"
	if key != learningAIReplyMetadataFor(other, citations, shared).Key {
		t.Fatal("shared key varied by account")
	}
	other.Prompt = "my test evidence"
	if key == learningAIReplyMetadataFor(other, citations, shared).Key {
		t.Fatal("prompt did not invalidate reply key")
	}
	other = first
	other.Mode = "worked_example"
	if key == learningAIReplyMetadataFor(other, citations, shared).Key {
		t.Fatal("mode did not invalidate reply key")
	}
	other = first
	changed := sanitizeCitations([]LearningAICitation{{ID: "two-sum", Title: "Two Sum", Text: "published v2"}})
	if key == learningAIReplyMetadataFor(other, changed, shared).Key {
		t.Fatal("grounding did not invalidate reply key")
	}
	if key == learningAIReplyMetadataFor(first, citations, learningAIProviderIdentity{Provider: "openai", Model: "gpt-b"}).Key {
		t.Fatal("model did not invalidate reply key")
	}
	byok := shared
	byok.BYOK = true
	if learningAIReplyMetadataFor(first, citations, byok).Key == learningAIReplyMetadataFor(otherWithOwner(first, "learner-b"), citations, byok).Key {
		t.Fatal("BYOK reply keys crossed account boundary")
	}
	if strings.Contains(hex.EncodeToString(key[:]), "published") {
		t.Fatal("cache key exposed source text")
	}
}

func TestLearningAIContentVersionAndProblemRevisionInvalidateCache(t *testing.T) {
	problemID := "two-sum"
	item := &content.ContentItem{
		ID: "two-sum-item", Title: "Two Sum", Kind: "problem",
		ProblemID: &problemID, ContentVersion: "v1",
	}
	first := learningAIContentHash(sanitizeCitations([]LearningAICitation{
		learningAIGroundingWithRevision(item, "2026-10-01T00:00:00Z"),
	}))
	item.ContentVersion = "v2"
	versionChanged := learningAIContentHash(sanitizeCitations([]LearningAICitation{
		learningAIGroundingWithRevision(item, "2026-10-01T00:00:00Z"),
	}))
	if first == versionChanged {
		t.Fatal("item content version did not invalidate cache")
	}
	item.ContentVersion = "v1"
	problemChanged := learningAIContentHash(sanitizeCitations([]LearningAICitation{
		learningAIGroundingWithRevision(item, "2026-10-02T00:00:00Z"),
	}))
	if first == problemChanged {
		t.Fatal("linked problem revision did not invalidate cache")
	}
	_, cacheable, err := (&Handler{repo: &coachingTestStore{}}).learningAIGroundingForItem(context.Background(), item)
	if cacheable || err != nil {
		t.Fatal("linked item without current problem revision was cacheable")
	}
}

func TestLearningAIPolicyTextHashChangesWithoutVersionBump(t *testing.T) {
	first := learningAIPolicyHashFor("Base instruction", map[string]string{
		"concept_explanation": "Ask a learner question.",
		"review_brief":        "Summarize one point.",
	})
	reordered := learningAIPolicyHashFor("Base instruction", map[string]string{
		"review_brief":        "Summarize one point.",
		"concept_explanation": "Ask a learner question.",
	})
	if first != reordered {
		t.Fatal("policy hash depends on map order")
	}
	changed := learningAIPolicyHashFor("Base instruction", map[string]string{
		"concept_explanation": "Ask two learner questions.",
		"review_brief":        "Summarize one point.",
	})
	if first == changed {
		t.Fatal("policy text edit did not change fingerprint")
	}
}

func TestLearningAIReplyKeyCoversGroundingPastProviderClip(t *testing.T) {
	provider := learningAIProviderIdentity{Provider: "openai", Model: "gpt-test"}
	first := cacheTestRequest("learner", "first", "concept_explanation", strings.Repeat("a", 6100)+"v1")
	second := first
	second.Grounding = []LearningAICitation{{ID: "two-sum", Title: "Two Sum", Text: strings.Repeat("a", 6100) + "v2"}}
	if sanitizeCitations(first.Grounding)[0].Text != sanitizeCitations(second.Grounding)[0].Text {
		t.Fatal("test requires provider context to have the same prefix")
	}
	if learningAIReplyMetadataFor(first, first.Grounding, provider).Key ==
		learningAIReplyMetadataFor(second, second.Grounding, provider).Key {
		t.Fatal("change after provider clip did not invalidate saved answer")
	}
}

func otherWithOwner(req LearningAIRequest, owner string) LearningAIRequest {
	req.OwnerID = owner
	return req
}

package content

import (
	"context"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/sync/singleflight"
)

// Pattern quests are derived from published content and share its cache lifetime.

type patternQuestsSnapshot struct {
	quests   []ContentPatternQuest
	cachedAt time.Time
}

type patternCardsSnapshot struct {
	cards    []PatternCard
	cachedAt time.Time
}

var (
	// patternQuestsCache bundles the slice and its timestamp in one immutable
	// snapshot so lock-free readers never observe a newly stored slice paired
	// with a zero or stale cachedAt timestamp.
	patternQuestsCache    atomic.Pointer[patternQuestsSnapshot]
	patternQuestCacheMu   sync.Mutex
	patternQuestVersion   uint64
	patternQuestLoadGroup singleflight.Group
	patternCardLoadGroup  singleflight.Group

	patternCardsCache       atomic.Pointer[patternCardsSnapshot]
	patternCardsCacheMu     sync.Mutex
	patternCardsVersion     uint64
	patternCardsRepoSFGroup singleflight.Group
)

func invalidatePatternQuestCache() {
	patternQuestCacheMu.Lock()
	patternQuestVersion++
	patternQuestsCache.Store(nil)
	patternQuestCacheMu.Unlock()
}

func invalidatePatternCardCache() {
	patternCardsCacheMu.Lock()
	patternCardsVersion++
	patternCardsCache.Store(nil)
	patternCardsCacheMu.Unlock()
}

func patternCardCacheToken() uint64 {
	patternCardsCacheMu.Lock()
	defer patternCardsCacheMu.Unlock()
	return patternCardsVersion
}

func cachedRepoPatternCards() ([]PatternCard, bool) {
	snap := patternCardsCache.Load()
	if snap == nil || time.Since(snap.cachedAt) >= catalogSnapshotCacheTTL {
		return nil, false
	}
	out := make([]PatternCard, len(snap.cards))
	copy(out, snap.cards)
	return out, true
}

func storeRepoPatternCards(cards []PatternCard, token uint64) {
	cp := make([]PatternCard, len(cards))
	copy(cp, cards)
	patternCardsCacheMu.Lock()
	defer patternCardsCacheMu.Unlock()
	if patternCardsVersion != token {
		return
	}
	patternCardsCache.Store(&patternCardsSnapshot{
		cards:    cp,
		cachedAt: time.Now(),
	})
}

func loadCachedRepoPatternCards(ctx context.Context, list func(context.Context) ([]PatternCard, error)) ([]PatternCard, error) {
	if cached, ok := cachedRepoPatternCards(); ok {
		return cached, nil
	}
	token := patternCardCacheToken()
	loaded, err := joinPublicLoad(ctx, &patternCardsRepoSFGroup, strconv.FormatUint(token, 10), func(ctx context.Context) (any, error) {
		if cached, ok := cachedRepoPatternCards(); ok {
			return cached, nil
		}
		cards, err := list(ctx)
		if err != nil {
			return nil, err
		}
		if cards == nil {
			cards = []PatternCard{}
		}
		storeRepoPatternCards(cards, token)
		out := make([]PatternCard, len(cards))
		copy(out, cards)
		return out, nil
	})
	if err != nil {
		return nil, err
	}
	return loaded.([]PatternCard), nil
}

func patternQuestCacheToken() uint64 {
	patternQuestCacheMu.Lock()
	defer patternQuestCacheMu.Unlock()
	return patternQuestVersion
}

func cachedPublicPatternQuests() ([]ContentPatternQuest, bool) {
	snap := patternQuestsCache.Load()
	if snap == nil {
		return nil, false
	}
	if time.Since(snap.cachedAt) >= catalogSnapshotCacheTTL {
		return nil, false
	}
	return clonePatternQuests(snap.quests), true
}

func storePublicPatternQuests(quests []ContentPatternQuest, token uint64) {
	cp := clonePatternQuests(quests)
	patternQuestCacheMu.Lock()
	defer patternQuestCacheMu.Unlock()
	if patternQuestVersion != token {
		return
	}
	patternQuestsCache.Store(&patternQuestsSnapshot{
		quests:   cp,
		cachedAt: time.Now(),
	})
}

func loadPublicPatternQuests(ctx context.Context, list func(context.Context) ([]ContentPatternQuest, error)) ([]ContentPatternQuest, error) {
	if cached, ok := cachedPublicPatternQuests(); ok {
		return cached, nil
	}
	token := patternQuestCacheToken()
	loaded, err := joinPublicLoad(ctx, &patternQuestLoadGroup, strconv.FormatUint(token, 10), func(ctx context.Context) (any, error) {
		if cached, ok := cachedPublicPatternQuests(); ok {
			return cached, nil
		}
		quests, err := list(ctx)
		if err != nil {
			return nil, err
		}
		if quests == nil {
			quests = []ContentPatternQuest{}
		}
		for i := range quests {
			quests[i].PassPct = 100
			quests[i].ContentVersion = checkpointServedVersion(quests[i].ContentVersion, "pattern")
		}
		storePublicPatternQuests(quests, token)
		return clonePatternQuests(quests), nil
	})
	if err != nil {
		return nil, err
	}
	return loaded.([]ContentPatternQuest), nil
}

func loadPublicPatternCards(ctx context.Context, list func(context.Context) ([]PatternCard, error)) ([]PatternCard, error) {
	loaded, err := joinPublicLoad(ctx, &patternCardLoadGroup, "public", func(ctx context.Context) (any, error) {
		cards, err := list(ctx)
		if err != nil {
			return nil, err
		}
		if cards == nil {
			cards = []PatternCard{}
		}
		out := make([]PatternCard, len(cards))
		copy(out, cards)
		return out, nil
	})
	if err != nil {
		return nil, err
	}
	return loaded.([]PatternCard), nil
}

func clonePatternQuests(in []ContentPatternQuest) []ContentPatternQuest {
	if in == nil {
		return []ContentPatternQuest{}
	}
	out := make([]ContentPatternQuest, len(in))
	copy(out, in)
	for i := range out {
		if in[i].DrawCount != nil {
			n := *in[i].DrawCount
			out[i].DrawCount = &n
		}
	}
	return out
}

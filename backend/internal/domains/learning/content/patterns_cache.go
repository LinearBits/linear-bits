package content

import (
	"context"
	"strconv"
	"time"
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

func (c *contentCache) patternCardCacheToken() uint64 {
	if c == nil {
		return 0
	}
	c.patternCardsMu.Lock()
	defer c.patternCardsMu.Unlock()
	return c.patternCardsVer
}

func (c *contentCache) cachedRepoPatternCards() ([]PatternCard, bool) {
	if c == nil {
		return nil, false
	}
	snap := c.patternCards.Load()
	if snap == nil || time.Since(snap.cachedAt) >= catalogSnapshotCacheTTL {
		return nil, false
	}
	out := make([]PatternCard, len(snap.cards))
	copy(out, snap.cards)
	return out, true
}

func (c *contentCache) storeRepoPatternCards(cards []PatternCard, token uint64) {
	if c == nil {
		return
	}
	cp := make([]PatternCard, len(cards))
	copy(cp, cards)
	c.patternCardsMu.Lock()
	defer c.patternCardsMu.Unlock()
	if c.patternCardsVer != token {
		return
	}
	c.patternCards.Store(&patternCardsSnapshot{
		cards:    cp,
		cachedAt: time.Now(),
	})
}

func (c *contentCache) loadCachedRepoPatternCards(ctx context.Context, list func(context.Context) ([]PatternCard, error)) ([]PatternCard, error) {
	if c == nil {
		cards, err := list(ctx)
		if err != nil {
			return nil, err
		}
		if cards == nil {
			return []PatternCard{}, nil
		}
		return cards, nil
	}
	if cached, ok := c.cachedRepoPatternCards(); ok {
		return cached, nil
	}
	token := c.patternCardCacheToken()
	loaded, err := joinPublicLoad(ctx, &c.patternCardsRepoSF, strconv.FormatUint(token, 10), func(ctx context.Context) (any, error) {
		if cached, ok := c.cachedRepoPatternCards(); ok {
			return cached, nil
		}
		cards, err := list(ctx)
		if err != nil {
			return nil, err
		}
		if cards == nil {
			cards = []PatternCard{}
		}
		c.storeRepoPatternCards(cards, token)
		out := make([]PatternCard, len(cards))
		copy(out, cards)
		return out, nil
	})
	if err != nil {
		return nil, err
	}
	return loaded.([]PatternCard), nil
}

func (c *contentCache) patternQuestCacheToken() uint64 {
	if c == nil {
		return 0
	}
	c.patternQuestMu.Lock()
	defer c.patternQuestMu.Unlock()
	return c.patternQuestVer
}

func (c *contentCache) cachedPublicPatternQuests() ([]ContentPatternQuest, bool) {
	if c == nil {
		return nil, false
	}
	snap := c.patternQuests.Load()
	if snap == nil {
		return nil, false
	}
	if time.Since(snap.cachedAt) >= catalogSnapshotCacheTTL {
		return nil, false
	}
	return clonePatternQuests(snap.quests), true
}

func (c *contentCache) storePublicPatternQuests(quests []ContentPatternQuest, token uint64) {
	if c == nil {
		return
	}
	cp := clonePatternQuests(quests)
	c.patternQuestMu.Lock()
	defer c.patternQuestMu.Unlock()
	if c.patternQuestVer != token {
		return
	}
	c.patternQuests.Store(&patternQuestsSnapshot{
		quests:   cp,
		cachedAt: time.Now(),
	})
}

func (c *contentCache) loadPublicPatternQuests(ctx context.Context, list func(context.Context) ([]ContentPatternQuest, error)) ([]ContentPatternQuest, error) {
	if c == nil {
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
		return quests, nil
	}
	if cached, ok := c.cachedPublicPatternQuests(); ok {
		return cached, nil
	}
	token := c.patternQuestCacheToken()
	loaded, err := joinPublicLoad(ctx, &c.patternQuestLoads, strconv.FormatUint(token, 10), func(ctx context.Context) (any, error) {
		if cached, ok := c.cachedPublicPatternQuests(); ok {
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
		c.storePublicPatternQuests(quests, token)
		return clonePatternQuests(quests), nil
	})
	if err != nil {
		return nil, err
	}
	return loaded.([]ContentPatternQuest), nil
}

func (c *contentCache) loadPublicPatternCards(ctx context.Context, list func(context.Context) ([]PatternCard, error)) ([]PatternCard, error) {
	if c == nil {
		cards, err := list(ctx)
		if err != nil {
			return nil, err
		}
		if cards == nil {
			return []PatternCard{}, nil
		}
		return cards, nil
	}
	loaded, err := joinPublicLoad(ctx, &c.patternCardLoads, "public", func(ctx context.Context) (any, error) {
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

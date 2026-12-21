package youtubestudio

import (
	"strings"
	"sync"
	"time"
)

const (
	youtubeStudioAIConfigMaxEntries = 512
	youtubeStudioAIConfigTTL        = 24 * time.Hour
)

type youtubeStudioProfileAIConfig struct {
	apiKey    string
	model     string
	updatedAt time.Time
}

type youtubeStudioRuntimeAIConfig struct {
	mu        sync.RWMutex
	provider  string
	apiKey    string
	model     string
	byProfile map[string]youtubeStudioProfileAIConfig
}

func newYouTubeStudioRuntimeAIConfig() *youtubeStudioRuntimeAIConfig {
	return &youtubeStudioRuntimeAIConfig{
		provider:  "openai",
		model:     "gpt-4o",
		byProfile: make(map[string]youtubeStudioProfileAIConfig),
	}
}

func (h *Handler) runtimeAIConfig() *youtubeStudioRuntimeAIConfig {
	h.aiConfigOnce.Do(func() {
		if h.aiConfig == nil {
			h.aiConfig = newYouTubeStudioRuntimeAIConfig()
		}
	})
	return h.aiConfig
}

func (h *Handler) setYouTubeStudioSessionAIConfig(profileID, apiKey string, clear bool, model string) {
	cfg := h.runtimeAIConfig()
	apiKey = strings.TrimSpace(apiKey)
	cfg.mu.Lock()
	defer cfg.mu.Unlock()
	if cfg.byProfile == nil {
		cfg.byProfile = make(map[string]youtubeStudioProfileAIConfig)
	}
	if profileID != "" {
		now := time.Now()
		scoped := cfg.byProfile[profileID]
		if clear {
			scoped.apiKey = ""
		} else if apiKey != "" {
			scoped.apiKey = apiKey
		}
		if model != "" {
			scoped.model = model
		}
		if scoped.apiKey == "" && scoped.model == "" {
			delete(cfg.byProfile, profileID)
			return
		}
		scoped.updatedAt = now
		if _, exists := cfg.byProfile[profileID]; !exists && len(cfg.byProfile) >= youtubeStudioAIConfigMaxEntries {
			evictExpiredOrOldestStudioAIConfigLocked(cfg, now)
		}
		cfg.byProfile[profileID] = scoped
		return
	}
	if clear {
		cfg.apiKey = ""
	} else if apiKey != "" {
		cfg.apiKey = apiKey
	}
	if model != "" {
		cfg.model = model
	}
}

func evictExpiredOrOldestStudioAIConfigLocked(cfg *youtubeStudioRuntimeAIConfig, now time.Time) {
	for k, v := range cfg.byProfile {
		if !v.updatedAt.IsZero() && now.Sub(v.updatedAt) > youtubeStudioAIConfigTTL {
			delete(cfg.byProfile, k)
		}
	}
	if len(cfg.byProfile) < youtubeStudioAIConfigMaxEntries {
		return
	}
	var oldestKey string
	var oldestAt time.Time
	first := true
	for k, v := range cfg.byProfile {
		if first || v.updatedAt.Before(oldestAt) {
			oldestKey, oldestAt, first = k, v.updatedAt, false
		}
	}
	if !first {
		delete(cfg.byProfile, oldestKey)
	}
}

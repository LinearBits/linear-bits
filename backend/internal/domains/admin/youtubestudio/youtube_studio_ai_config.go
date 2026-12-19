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

var globalYouTubeAIConfig = &youtubeStudioRuntimeAIConfig{
	provider:  "openai",
	model:     "gpt-4o",
	byProfile: make(map[string]youtubeStudioProfileAIConfig),
}

func setYouTubeStudioSessionAIConfig(profileID, apiKey string, clear bool, model string) {
	apiKey = strings.TrimSpace(apiKey)
	globalYouTubeAIConfig.mu.Lock()
	defer globalYouTubeAIConfig.mu.Unlock()
	if globalYouTubeAIConfig.byProfile == nil {
		globalYouTubeAIConfig.byProfile = make(map[string]youtubeStudioProfileAIConfig)
	}
	if profileID != "" {
		now := time.Now()
		scoped := globalYouTubeAIConfig.byProfile[profileID]
		if clear {
			scoped.apiKey = ""
		} else if apiKey != "" {
			scoped.apiKey = apiKey
		}
		if model != "" {
			scoped.model = model
		}
		if scoped.apiKey == "" && scoped.model == "" {
			delete(globalYouTubeAIConfig.byProfile, profileID)
			return
		}
		scoped.updatedAt = now
		if _, exists := globalYouTubeAIConfig.byProfile[profileID]; !exists && len(globalYouTubeAIConfig.byProfile) >= youtubeStudioAIConfigMaxEntries {
			evictExpiredOrOldestStudioAIConfigLocked(now)
		}
		globalYouTubeAIConfig.byProfile[profileID] = scoped
		return
	}
	if clear {
		globalYouTubeAIConfig.apiKey = ""
	} else if apiKey != "" {
		globalYouTubeAIConfig.apiKey = apiKey
	}
	if model != "" {
		globalYouTubeAIConfig.model = model
	}
}

func evictExpiredOrOldestStudioAIConfigLocked(now time.Time) {
	for k, v := range globalYouTubeAIConfig.byProfile {
		if !v.updatedAt.IsZero() && now.Sub(v.updatedAt) > youtubeStudioAIConfigTTL {
			delete(globalYouTubeAIConfig.byProfile, k)
		}
	}
	if len(globalYouTubeAIConfig.byProfile) < youtubeStudioAIConfigMaxEntries {
		return
	}
	var oldestKey string
	var oldestAt time.Time
	first := true
	for k, v := range globalYouTubeAIConfig.byProfile {
		if first || v.updatedAt.Before(oldestAt) {
			oldestKey, oldestAt, first = k, v.updatedAt, false
		}
	}
	if !first {
		delete(globalYouTubeAIConfig.byProfile, oldestKey)
	}
}

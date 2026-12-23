package youtubestudio

import (
	"encoding/json"
	"time"
)

type studioArticlesListResponse struct {
	Articles []*StudioArticleRecord `json:"articles"`
}

type publicStudioArticlesResponse struct {
	Articles     []publicStudioArticle `json:"articles"`
	StatusBySlug map[string]string     `json:"statusBySlug"`
}

type studioLibraryResponse struct {
	Scripts              []*YouTubeScriptRecord `json:"scripts"`
	Articles             []*StudioArticleRecord `json:"articles"`
	TeleprompterSettings json.RawMessage        `json:"teleprompterSettings"`
	SyncedAt             time.Time              `json:"syncedAt"`
}

type studioDeletedResponse struct {
	Deleted string `json:"deleted"`
}

type studioResourceResponse struct {
	Resource  *YouTubeResourceRecord `json:"resource"`
	Persisted string                 `json:"persisted"`
}

type studioResourceDeletedResponse struct {
	Deleted   string `json:"deleted"`
	Persisted string `json:"persisted"`
}

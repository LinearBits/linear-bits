package learning

import (
	"context"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Content metadata is read only and is never included in learner payloads.
type operatorContentMetadata struct {
	Kind               string  `json:"kind"`
	ItemID             string  `json:"itemId"`
	RoomID             *string `json:"roomId"`
	SampleID           *string `json:"sampleId"`
	CreatedAt          *string `json:"createdAt"`
	UpdatedAt          *string `json:"updatedAt"`
	PublishedAt        *string `json:"publishedAt"`
	StatusChangedAt    *string `json:"statusChangedAt"`
	Status             *string `json:"status"`
	UpdatedBy          *string `json:"updatedBy"`
	Source             *string `json:"source"`
	RoomIndexedAt      *string `json:"roomIndexedAt"`
	RoomIndexUpdatedAt *string `json:"roomIndexUpdatedAt"`
	AssetCreatedAt     *string `json:"assetCreatedAt"`
	AssetCreatedBy     *string `json:"assetCreatedBy"`
	AssetWidth         *int    `json:"assetWidth"`
	AssetHeight        *int    `json:"assetHeight"`
	AssetBytes         *int    `json:"assetBytes"`
	OriginalName       *string `json:"originalName"`
	Version            *int64  `json:"version"`
	SourceDigest       *string `json:"sourceDigest"`
	AssetKey           *string `json:"assetKey"`
	SourceImagePath    *string `json:"sourceImagePath"`
}

type operatorContentMetadataStore interface {
	MemoryRoomOperatorMetadata(context.Context, string, string) (operatorContentMetadata, error)
	IllustrationOperatorMetadata(context.Context, string, string, string) (operatorContentMetadata, error)
}

func (h *Handler) registerContentMetadataRoutes(mux httproute.Router) {
	mux = httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("forbidden"))
	mux.HandleFunc("GET /api/admin/content/metadata", h.learnGated(h.handleOperatorContentMetadata))
}

func (h *Handler) handleOperatorContentMetadata(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.contentViewer(w, r)
	if !ok {
		return
	}
	if !actor.IsAdminTier() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	q := r.URL.Query()
	kind := q.Get("kind")
	itemID := strings.TrimSpace(q.Get("itemId"))
	roomID := strings.TrimSpace(q.Get("roomId"))
	sampleID := strings.TrimSpace(q.Get("sampleId"))
	src := strings.TrimSpace(q.Get("src"))
	// The query decoder passes NUL and invalid UTF-8 through, and either one
	// reaches a Postgres text parameter as a 500 (see validMemoryRoomItemID).
	if len(itemID) == 0 || len(itemID) > 200 || len(sampleID) > 120 || len(src) > 2048 ||
		!pgTextParam(itemID) || !pgTextParam(sampleID) || !pgTextParam(src) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid content identifier")
		return
	}
	switch kind {
	case "memory-room":
		if !memoryRoomIDPattern.MatchString(roomID) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid room identifier")
			return
		}
	case "illustration":
		if roomID != "" || (sampleID == "" && src == "") {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid illustration identifier")
			return
		}
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "invalid metadata kind")
		return
	}
	store, ok := storeOrUnavailable[operatorContentMetadataStore](h, w, "content metadata unavailable")
	if !ok {
		return
	}
	var meta operatorContentMetadata
	var err error
	if kind == "memory-room" {
		meta, err = store.MemoryRoomOperatorMetadata(r.Context(), itemID, roomID)
	} else {
		meta, err = store.IllustrationOperatorMetadata(r.Context(), itemID, sampleID, src)
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "content metadata unavailable")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, meta)
}

func pgTextParam(s string) bool {
	return utf8.ValidString(s) && !strings.ContainsRune(s, 0)
}

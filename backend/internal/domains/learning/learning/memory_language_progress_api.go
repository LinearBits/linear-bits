package learning

import (
	"context"
	"errors"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxMemoryLanguageProgressRequestSize = 64 << 10
	maxMemoryLanguageCompletedQuestions  = 140
	memoryLanguageProgressVersion        = "v2.2"
)

var (
	ErrMemoryLanguageProgressConflict = errors.New("memory language progress revision conflict")
	memoryLanguageQuestionIDs         = func() map[string]struct{} {
		ids := []string{
			"gigabyte-ripples", "badger-deep-tunnel", "sorted-jars", "dex-big-head",
			"too-hot-too-cold", "two-windows", "sliding-window", "split-staircase",
			"two-walkers", "looping-footprints", "taller-arrival", "lamp-carrier",
			"greedy-grab", "minions", "sad-return", "gear-nest", "stairwell-landing",
			"nesting-drawers", "plate-tower", "ticket-hallway",
			"beacon-rolled-sheet", "beacon-minion-basket", "beacon-barrier",
			"beacon-family-table", "beacon-shortest-rope", "beacon-re-link",
			"beacon-chalk-pair", "beacon-byte-switches", "beacon-magnifying-glass",
			"beacon-open-machine", "beacon-booking-board", "beacon-tile-march",
			"beacon-long-arms", "beacon-shelf-rank", "beacon-shuffled-deck",
			"beacon-height-lineup", "beacon-shorter-arrival", "beacon-null-doorway",
			"modifier-sorting", "modifier-frequency-counting",
			"modifier-visited-or-seen", "modifier-partitioning", "modifier-reversal",
			"modifier-running-total-or-prefix-accumulation", "modifier-duplicate-detection",
			"setting-pantry-run", "setting-compositor-bench", "setting-key-cabinet",
			"setting-chain-workshop", "setting-detective-corkboard", "setting-tiled-floor",
			"setting-partition-maze", "setting-trophy-shelf", "setting-hotel-booking-board",
			"setting-conveyor-slot", "setting-gear-machine", "setting-lantern-corridors",
			"setting-breaker-panel", "setting-workshop-bench", "prop-cross-empty-slot",
			"prop-high-water-peg", "prop-under-arm-temp", "prop-output-bench",
			"prop-open-lids-behind", "prop-lidded-run-ahead", "prop-skipped-lid",
			"prop-adjacent-hands", "prop-two-end-vessels", "prop-lazy-susan-ring-buffer",
			"prop-pigeonhole-bucket-rack", "prop-prefix-vessel-row", "prop-string-type-case",
			"prop-map-bare-tag-vs-keyed-tag", "prop-bare-hook",
			"prop-queue-two-counters-deque", "prop-dummy-ring", "prop-carabiner-saved-next",
			"prop-list-link-size-sorted", "prop-rail-end-cap", "prop-landing-niche-value",
			"prop-plate-and-lid", "prop-drag-scuffs", "prop-graph-clusters-components",
			"prop-corkboard-photo-flip", "prop-edge-list-on-the-desk", "prop-skirting-bounds",
			"prop-laid-over-tiles", "prop-checker-chip-state", "prop-next-cells-plate-tower",
			"prop-drawer-depth-matches-trench", "prop-trie-closed-box-end-of-word",
			"prop-spacer-blanks", "prop-board-loose-slat-tray", "prop-stream-k-trough",
			"prop-peek-flap", "prop-lazy-switch", "prop-bench-slot-lever-lip",
			"prop-armful-batch", "prop-lashed-pair", "prop-two-plate-towers-queue",
			"prop-memo-jars-on-the-works", "prop-two-mirrored-shelves-median",
			"inference-aged-wait", "inference-cache-carrier", "inference-shared-result",
			"inference-lazy-work", "inference-shared-handle", "inference-undo-checkpoint",
			"inference-stale-answer", "inference-circular-wait", "inference-producer-backpressure",
			"inference-idempotent-press", "inference-independent-copy", "inference-consumed-token",
			"inference-pigeonhole-overflow", "inference-signature-collision", "inference-local-recompute",
			"inference-dangling-handle", "inference-saturated-bound", "inference-partial-batch",
			"inference-overlap-correction", "inference-conserved-transfer", "inference-all-results-join",
			"inference-exclusive-access", "inference-order-matters", "inference-fallback-tool",
			"inference-deadline-stop", "inference-propagation-lag",
			"beacon-big-head", "state-building-from-solved-states",
			"difficulty-easy", "difficulty-medium", "difficulty-hard",
			"climb-no-climb", "climb-short-switchback", "climb-one-straight-run",
			"climb-run-with-switchback-landings", "climb-run-doubling-back",
			"climb-stairs-splitting-at-every-landing", "climb-fan-at-every-landing",
		}
		out := make(map[string]struct{}, len(ids))
		for _, id := range ids {
			out[id] = struct{}{}
		}
		return out
	}()
)

type MemoryLanguageProgressDTO struct {
	Version              string     `json:"version"`
	CompletedQuestionIDs []string   `json:"completedQuestionIds"`
	Revision             int64      `json:"revision"`
	UpdatedAt            *time.Time `json:"updatedAt,omitempty"`
}

type MemoryLanguageProgressImportDTO struct {
	Version              string   `json:"version"`
	CompletedQuestionIDs []string `json:"completedQuestionIds"`
}

type memoryLanguageProgressPutBody struct {
	Version              string   `json:"version"`
	CompletedQuestionIDs []string `json:"completedQuestionIds"`
	Revision             *int64   `json:"revision"`
}

type MemoryLanguageProgressStore interface {
	GetMemoryLanguageProgress(
		ctx context.Context,
		ownerID string,
		version string,
	) (MemoryLanguageProgressDTO, bool, error)
	UpsertMemoryLanguageProgress(
		ctx context.Context,
		ownerID string,
		progress MemoryLanguageProgressDTO,
		expectedRevision int64,
	) (MemoryLanguageProgressDTO, error)
}

func normalizeMemoryLanguageProgress(
	version string,
	completed []string,
) (MemoryLanguageProgressDTO, error) {
	version = strings.TrimSpace(version)
	if version != memoryLanguageProgressVersion {
		return MemoryLanguageProgressDTO{}, errors.New("invalid memory language version")
	}
	if len(completed) > maxMemoryLanguageCompletedQuestions {
		return MemoryLanguageProgressDTO{}, errors.New("too many completed memory language questions")
	}
	seen := make(map[string]bool, len(completed))
	ids := make([]string, 0, len(completed))
	for _, raw := range completed {
		id := strings.TrimSpace(raw)
		if _, ok := memoryLanguageQuestionIDs[id]; !ok {
			return MemoryLanguageProgressDTO{}, errors.New("invalid memory language question id")
		}
		if !seen[id] {
			seen[id] = true
			ids = append(ids, id)
		}
	}
	sort.Strings(ids)
	return MemoryLanguageProgressDTO{Version: version, CompletedQuestionIDs: ids}, nil
}

func unionMemoryLanguageQuestionIDs(stored, incoming []string) []string {
	seen := make(map[string]bool, len(stored)+len(incoming))
	all := make([]string, 0, len(stored)+len(incoming))
	for _, id := range append(append([]string(nil), stored...), incoming...) {
		if !seen[id] {
			seen[id] = true
			all = append(all, id)
		}
	}
	sort.Strings(all)
	return all
}

func newMemoryLanguageQuestionCount(stored, merged []string) int {
	seen := make(map[string]bool, len(stored))
	for _, id := range stored {
		seen[id] = true
	}
	count := 0
	for _, id := range merged {
		if !seen[id] {
			count++
		}
	}
	return count
}

func (h *Handler) memoryLanguageProgressStore(
	w http.ResponseWriter,
) (MemoryLanguageProgressStore, bool) {
	return storeOrUnavailable[MemoryLanguageProgressStore](h, w, "memory language progress unavailable")
}

func (h *Handler) handleGetMemoryLanguageProgress(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	requested, err := normalizeMemoryLanguageProgress(r.URL.Query().Get("version"), nil)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	store, ok := h.memoryLanguageProgressStore(w)
	if !ok {
		return
	}
	progress, found, err := store.GetMemoryLanguageProgress(r.Context(), owner, requested.Version)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !found {
		progress = requested
	}
	if progress.CompletedQuestionIDs == nil {
		progress.CompletedQuestionIDs = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, memoryLanguageProgressResponse{Progress: progress})
}

func (h *Handler) handlePutMemoryLanguageProgress(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryLanguageProgressRequestSize)
	var body memoryLanguageProgressPutBody
	if !decode(w, r, &body) {
		return
	}
	if body.Revision == nil || *body.Revision < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "revision must be non-negative")
		return
	}
	incoming, err := normalizeMemoryLanguageProgress(body.Version, body.CompletedQuestionIDs)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	store, ok := h.memoryLanguageProgressStore(w)
	if !ok {
		return
	}
	existing, found, err := store.GetMemoryLanguageProgress(r.Context(), owner, incoming.Version)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load failed")
		return
	}
	if !found {
		existing = MemoryLanguageProgressDTO{
			Version: incoming.Version, CompletedQuestionIDs: []string{},
		}
	}
	if existing.Revision != *body.Revision {
		httputil.WriteErr(w, http.StatusConflict, ErrMemoryLanguageProgressConflict.Error())
		return
	}
	merged := unionMemoryLanguageQuestionIDs(existing.CompletedQuestionIDs, incoming.CompletedQuestionIDs)
	if len(merged) > maxMemoryLanguageCompletedQuestions {
		httputil.WriteErr(w, http.StatusBadRequest, "too many completed memory language questions")
		return
	}
	if newMemoryLanguageQuestionCount(existing.CompletedQuestionIDs, merged) > 1 {
		httputil.WriteErr(w, http.StatusBadRequest, "progress may grow by at most one question per sync")
		return
	}
	if len(merged) == len(existing.CompletedQuestionIDs) {
		httputil.WriteJSON(w, http.StatusOK, memoryLanguageProgressResponse{Progress: existing})
		return
	}
	incoming.CompletedQuestionIDs = merged
	progress, err := store.UpsertMemoryLanguageProgress(r.Context(), owner, incoming, *body.Revision)
	if errors.Is(err, ErrMemoryLanguageProgressConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, memoryLanguageProgressResponse{Progress: progress})
}

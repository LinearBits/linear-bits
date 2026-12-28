package content

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const PublicProblemPreviewVersion = "v1"

type PublicProblemPreviewCourse struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

type PublicProblemPreviewRoom struct {
	ImageURL string `json:"imageUrl"`
	Caption  string `json:"caption"`
	Cue      string `json:"cue"`
}

type PublicProblemPreviewRecall struct {
	Prompt   string `json:"prompt"`
	Answer   string `json:"answer"`
	Feedback string `json:"feedback"`
}

type PublicProblemPreviewLink struct {
	ItemID string `json:"itemId"`
	Title  string `json:"title"`
}

// PublicProblemPreview is the only anonymous problem-detail contract. Its
// explicit fields prevent full problem bodies, solutions, runner data, extra
// rooms, decoder state, and premium methods from crossing this boundary.
type PublicProblemPreview struct {
	Version         string                     `json:"version"`
	ItemID          string                     `json:"itemId"`
	Title           string                     `json:"title"`
	Summary         string                     `json:"summary"`
	Difficulty      string                     `json:"difficulty"`
	Pattern         string                     `json:"pattern"`
	Course          PublicProblemPreviewCourse `json:"course"`
	Room            PublicProblemPreviewRoom   `json:"room"`
	Recall          PublicProblemPreviewRecall `json:"recall"`
	RelatedProblems []PublicProblemPreviewLink `json:"relatedProblems"`
	// Locked marks a Pro problem's teaser: its room image, caption and cue are
	// blank, because only Free problems show their memory room to everyone.
	Locked bool `json:"locked"`
}

type publicProblemPreviewCollection struct {
	Version string                 `json:"version"`
	Items   []PublicProblemPreview `json:"items"`
}

type publicProblemPreviewRecord struct {
	Preview        PublicProblemPreview
	RelatedItemIDs []string
	// ProblemID is the problem behind the item; its paywall decides whether
	// the room is shown.
	ProblemID string
}

type publicProblemPreviewStore interface {
	PublicProblemPreviewRecords(context.Context, []string) ([]publicProblemPreviewRecord, error)
}

// memoryGalleryExtraTourItemID is the one Free problem the Free Practice Plan
// does not step through: the hash-map Two Sum (migration 330 frees both Two
// Sums). The Memory gallery's tour shows it right after two-sum-sorted, so the
// tour walks every Free problem — twenty open rooms beside the five Pro plan
// steps' teasers — instead of nineteen.
const memoryGalleryExtraTourItemID = "prep-arrays-two-sum"

// canonicalPublicProblemItemIDs is the Memory gallery tour, in order: 25
// featured problems spanning Easy open rooms and Medium/Hard Pro teaser stops
// paired with linear-learn's MEMORY_GALLERY_TOUR_ITEM_IDS.
func canonicalPublicProblemItemIDs() []string {
	return []string{
		"two-sum-sorted",
		memoryGalleryExtraTourItemID,
		"valid-palindrome-core",
		"frequency-counts-core",
		"reverse-linked-list",
		"validate-parentheses-core",
		"tree-traversals",
		"trie-methods-core",
		"heap-operations",
		"sorted-matrix-search-core",
		"department-salaries-core",
		"subsets",
		"number-of-islands",
		"topological-sort",
		"binary-search",
		"climbing-stairs",
		"edit-distance",
		"interval-scheduling",
		"minimum-window-substring-core",
		"three-sum-core",
		"merge-intervals-core",
		"subarray-sum-k-core",
		"powx-n-core",
		"file-line-iterator-core",
		"lru-cache-core",
	}
}

func isCanonicalPublicProblemItemID(itemID string) bool {
	for _, candidate := range canonicalPublicProblemItemIDs() {
		if itemID == candidate {
			return true
		}
	}
	return false
}

// loadPublicProblemPreviews returns previews shared between requests; callers
// must not mutate them.
func (h *Handler) loadPublicProblemPreviews(ctx context.Context) ([]PublicProblemPreview, error) {
	return h.publicPreviews.load(ctx, h.cache.catalogToken, h.buildPublicProblemPreviews)
}

func (h *Handler) buildPublicProblemPreviews(ctx context.Context) ([]PublicProblemPreview, error) {
	store, ok := h.repo.(publicProblemPreviewStore)
	if !ok {
		return nil, fmt.Errorf("content store does not support public problem previews")
	}
	manifest := canonicalPublicProblemItemIDs()
	records, err := store.PublicProblemPreviewRecords(ctx, manifest)
	if err != nil {
		return nil, err
	}
	// The tier decides what this shared, CDN-cached projection shows, so an
	// unreadable paywall registry is a failure rather than "no paywalls".
	if h.engine != nil && h.engine.HasPaywallRegistry() {
		if err := h.engine.LoadPaywallCatalog(ctx); err != nil {
			return nil, fmt.Errorf("public previews need the paywall registry: %w", err)
		}
	}
	allowed := make(map[string]bool, len(manifest))
	for _, id := range manifest {
		allowed[id] = true
	}
	// One archived, unpublished or half-edited item drops out of the
	// projection on its own; it never takes the other teasers down with it.
	skip := func(id, reason string) {
		slog.WarnContext(ctx, "content: public preview item skipped", "item", id, "reason", reason)
	}
	byID := make(map[string]publicProblemPreviewRecord, len(records))
	returned := make(map[string]bool, len(records))
	for _, record := range records {
		id := strings.TrimSpace(record.Preview.ItemID)
		returned[id] = true
		if !allowed[id] {
			skip(id, "not in the free-practice manifest")
			continue
		}
		if _, duplicate := byID[id]; duplicate {
			skip(id, "returned twice by the store")
			continue
		}
		record.Preview.Version = PublicProblemPreviewVersion
		record.Preview.RelatedProblems = []PublicProblemPreviewLink{}
		imageURL, exists := canonicalPublicProblemImageURLs[id]
		if !exists || strings.TrimSpace(imageURL) == "" {
			skip(id, "no approved room image")
			continue
		}
		record.Preview.Room.ImageURL = imageURL
		approvedCopy, exists := canonicalPublicProblemCopyByID[id]
		if !exists {
			skip(id, "no approved copy")
			continue
		}
		record.Preview.Summary = approvedCopy.Summary
		record.Preview.Pattern = approvedCopy.Pattern
		record.Preview.Room.Caption = approvedCopy.Caption
		record.Preview.Room.Cue = approvedCopy.Cue
		// Recall is rebuilt at the anonymous boundary from fields already approved
		// for public display. Never trust a store-supplied answer: the historical
		// repository populated it from memory_room_specs.probe decoder data.
		record.Preview.Recall = PublicProblemPreviewRecall{
			Prompt:   "With the notes hidden, what pattern should this room bring back?",
			Answer:   strings.TrimSpace(record.Preview.Pattern),
			Feedback: strings.TrimSpace(record.Preview.Room.Cue) + " The pattern is " + strings.TrimSpace(record.Preview.Pattern) + ".",
		}
		// Five plan steps are Pro since migration 330. Their room is the paid
		// part, so the anonymous teaser keeps the title, summary and pattern and
		// drops the image, caption and cue.
		if !h.publicPreviewRoomOpen(ctx, id, record.ProblemID) {
			record.Preview.Locked = true
			record.Preview.Room = PublicProblemPreviewRoom{}
			record.Preview.Recall.Feedback = "The pattern is " + strings.TrimSpace(record.Preview.Pattern) + "."
		}
		if strings.TrimSpace(record.Preview.Title) == "" ||
			strings.TrimSpace(record.Preview.Summary) == "" ||
			strings.TrimSpace(record.Preview.Difficulty) == "" ||
			strings.TrimSpace(record.Preview.Pattern) == "" ||
			strings.TrimSpace(record.Preview.Course.ID) == "" ||
			strings.TrimSpace(record.Preview.Course.Title) == "" {
			skip(id, "incomplete problem metadata")
			continue
		}
		if (!record.Preview.Locked && (strings.TrimSpace(record.Preview.Room.Caption) == "" ||
			strings.TrimSpace(record.Preview.Room.Cue) == "")) ||
			strings.TrimSpace(record.Preview.Recall.Prompt) == "" ||
			strings.TrimSpace(record.Preview.Recall.Answer) == "" ||
			strings.TrimSpace(record.Preview.Recall.Feedback) == "" {
			skip(id, "incomplete room recall content")
			continue
		}
		byID[id] = record
	}
	if len(byID) == 0 {
		return nil, fmt.Errorf("public preview manifest resolved none of %d items", len(manifest))
	}

	previews := make([]PublicProblemPreview, 0, len(byID))
	for _, id := range manifest {
		record, ok := byID[id]
		if !ok {
			if !returned[id] {
				skip(id, "not a live published problem item")
			}
			continue
		}
		previews = append(previews, record.Preview)
	}
	for i := range previews {
		preview := &previews[i]
		seen := map[string]bool{preview.ItemID: true}
		add := func(candidateID string) {
			if len(preview.RelatedProblems) >= 3 || seen[candidateID] {
				return
			}
			candidate, exists := byID[candidateID]
			if !exists {
				return
			}
			seen[candidateID] = true
			preview.RelatedProblems = append(preview.RelatedProblems, PublicProblemPreviewLink{
				ItemID: candidate.Preview.ItemID,
				Title:  candidate.Preview.Title,
			})
		}
		for _, relatedID := range byID[preview.ItemID].RelatedItemIDs {
			add(relatedID)
		}
		for _, candidate := range previews {
			if candidate.Pattern == preview.Pattern || candidate.Course.ID == preview.Course.ID {
				add(candidate.ItemID)
			}
		}
		for offset := 1; len(preview.RelatedProblems) < 3 && offset < len(previews); offset++ {
			add(previews[(i+offset)%len(previews)].ItemID)
		}
	}
	return previews, nil
}

// publicPreviewRoomOpen reports whether a plan step's problem is in the Free
// library, the only rooms the anonymous projection may show. It fails closed:
// no paywall registry, an unknown problem, any paywall row on the problem or
// the template item (plan, offer or entitlement), or a Pro-course wall the
// free set does not lift all keep the room locked.
func (h *Handler) publicPreviewRoomOpen(ctx context.Context, itemID, problemID string) bool {
	if h == nil || h.engine == nil || !h.engine.HasPaywallRegistry() {
		return false
	}
	problemID = strings.TrimSpace(problemID)
	if problemID == "" {
		problemID = h.itemProblemID(ctx, &ContentItem{ID: itemID})
	}
	if problemID == "" {
		return false
	}
	if _, walled := h.engine.PaywallFor(ctx, "problem", problemID); walled {
		return false
	}
	if _, walled := h.engine.PaywallFor(ctx, "item", itemID); walled {
		return false
	}
	_, walled, known := h.proCourseWall(ctx, problemID)
	return known && !walled
}

func (h *Handler) handlePublicProblemPreviews(w http.ResponseWriter, r *http.Request) {
	previews, err := h.loadPublicProblemPreviews(r.Context())
	if err != nil {
		if requestWasCanceled(r, err) {
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "public previews unavailable")
		return
	}
	writePublicPreviewJSON(w, r, publicProblemPreviewCollection{
		Version: PublicProblemPreviewVersion,
		Items:   previews,
	})
}

func (h *Handler) handlePublicProblemPreview(w http.ResponseWriter, r *http.Request) {
	itemID := itemalias.Canonical(sanitizeID(r.PathValue("itemId")))
	if itemID == "" || !isCanonicalPublicProblemItemID(itemID) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	previews, err := h.loadPublicProblemPreviews(r.Context())
	if err != nil {
		if requestWasCanceled(r, err) {
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "public preview unavailable")
		return
	}
	for _, preview := range previews {
		if preview.ItemID == itemID {
			writePublicPreviewJSON(w, r, preview)
			return
		}
	}
	httputil.WriteErr(w, http.StatusNotFound, "not found")
}

const publicPreviewCacheControl = "public, max-age=300, s-maxage=300, stale-while-revalidate=60"

func writePublicPreviewJSON(w http.ResponseWriter, r *http.Request, value any) {
	payload, err := json.Marshal(value)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "encode failed")
		return
	}
	sum := sha256.Sum256(payload)
	etag := fmt.Sprintf("\"%x\"", sum)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	// Kept short at the CDN: a paywall change (free set → Pro) must stop
	// serving the preview within minutes, and the ETag keeps revalidation cheap.
	w.Header().Set("Cache-Control", publicPreviewCacheControl)
	w.Header().Set("ETag", etag)
	if etagMatches(r.Header.Get("If-None-Match"), etag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(payload)
}

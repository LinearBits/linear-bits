package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxMemoryRoomChoicesPush     = 1000
	maxMemoryRoomChoicesReqBytes = 512 << 10
)

// Room ids are content slugs the frontend derives from catalog filenames:
// `problem` (a problem's own painting), `problem-<name>` (a further painting of
// its own), or a shared-hall scene id such as `two-pointers`.
var memoryRoomIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,79}$`)

// MemoryRoomChoiceStore is the owner-scoped persistence surface for which memory
// room a learner picked per problem. Kept separate from the legacy learner Store
// interface so narrow test doubles do not have to widen.
type MemoryRoomChoiceStore interface {
	ListMemoryRoomChoices(ctx context.Context, ownerID string, limit int) ([]MemoryRoomChoiceDTO, error)
	UpsertMemoryRoomChoices(
		ctx context.Context,
		ownerID string,
		choices []MemoryRoomChoiceDTO,
	) ([]MemoryRoomChoiceDTO, error)
}

type MemoryRoomChoiceDTO struct {
	ItemID    string    `json:"itemId"`
	RoomID    string    `json:"roomId"`
	ChosenAt  time.Time `json:"chosenAt"`
	UpdatedAt time.Time `json:"updatedAt,omitempty"`
}

// Release policy for the `memory_rooms` flag — close the surface, keep the
// desk. `memory_rooms` is declared client_server. The reason an operator
// reaches for it is the content itself (bad, leaked or wrong room art), so
// unlike the `interview` drain, READS close here too: a read that keeps
// serving the plates defeats the switch. What stays up is the operator's own
// review desk, which is how the takedown gets finished and undone.
//
// failureMode is "open": an unreadable override store or a dead
// `/api/config/site` must not impersonate this takedown (that hid the Memory
// header pill while Library, Practice, and BigO City stayed). The rows below
// are about the flag being *off*, not about a config outage.
//
// This is an explicit allow-list, not a pattern. The surface spans four
// register functions — this one, registerMemoryRoomStudyRoutes
// (memory_room_study_api.go), registerMemoryRoomAdminRoutes
// (memory_room_admin_api.go) and registerMemoryRoomAnnotationRoutes
// (memory_room_annotations_api.go) — and every route any of them mounts is
// listed below. If you add one, decide which side it is on and say why;
// memory_rooms_release_flags_test.go walks the package's source and fails on a
// route that appears in neither table.
//
// CLOSED when `memory_rooms` is off (503 + Retry-After: 60):
//   - GET /api/learn/memory-rooms/{itemId}   room content: spec, summary, lexicon
//   - GET /api/memory-room-overrides         room content: the published-room manifest;
//     unauthenticated and proxy-cached, the widest read on the surface
//   - GET /api/memory-room-annotations       room content: measured dot placements per plate;
//     unauthenticated and proxy-cached
//   - GET /api/memory-room-choices           a learner's own picks — see below
//   - PUT /api/memory-room-choices           the write that records one
//   - GET /api/learning/memory-room-study    a learner's notes, recall log and drill scores
//   - PUT /api/learning/memory-room-study    the write that syncs them; same reasoning as
//     the choice routes, spelled out at registerMemoryRoomStudyRoutes
//
// The two choice routes are the judgement call. They carry learner progress,
// not art, and progress reads are the kind of thing a drain normally keeps
// open. They close anyway: a pick is a selection OVER the content being taken
// down, no surface outside the rooms pages reads it, and the client loses
// nothing — `store/persistence/memoryRoomChoices.ts` keeps its local mirror
// when a pull fails, and `lib/network/syncResult.ts` classifies a 503 push as
// retryable, so unpushed picks land when the flag comes back. Leaving them open
// would keep half a switched-off surface live for no one's benefit.
//
// OPEN while `memory_rooms` is off — every /api/admin/memory-rooms* route:
//   - GET    /api/admin/memory-rooms                                 review-desk read
//   - PUT    /api/admin/memory-rooms/{itemId}                        gallery unpublish/reorder
//   - POST   /api/admin/memory-rooms/{itemId}/{roomId}/status        single-room unpublish
//   - POST   /api/admin/memory-rooms/{itemId}/{roomId}/default       platform default pin
//   - DELETE /api/admin/memory-rooms/{itemId}                        reset display overrides
//   - GET    /api/admin/memory-rooms/annotations                     CAS read (carries `version`)
//   - PUT    /api/admin/memory-rooms/{itemId}/{roomId}/annotations   operator dot placement
//   - DELETE /api/admin/memory-rooms/{itemId}/{roomId}/annotations   operator dot clear
//
// They are all behind CanEditContent (memoryRoomAdmin), and none of them can
// reach a learner while the flag is off, because every learner route above is
// closed — they write into a store nothing serves. Closing them would take away
// the desk an operator uses to unpublish the bad plate and get the surface
// back, which is the same de-escalation carve-out internal/calendly keeps for
// the `interview` flag.
//
// Independent of `scenes`: a Scene Book takedown must not close a room, and the
// problem_scenes ENTITLEMENT paywall on the room read is a billing control, not
// a release one. Both are pinned by TestMemoryRoomsSurviveASceneBookTakedown
// and TestMemoryRoomSurfaceStaysIndependentOfTheScenesFlag.
func (h *Handler) registerMemoryRoomChoiceRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.Delegated), httproute.Free())
	free.HandleFunc("GET /api/learn/memory-rooms/{itemId}", h.learnGated(h.handleGetMemoryRoom))
	saved.HandleFunc("GET /api/memory-room-choices", h.learnGated(h.handleGetMemoryRoomChoices))
	saved.HandleFunc("PUT /api/memory-room-choices", h.learnGated(h.handlePutMemoryRoomChoices))
}

func (h *Handler) memoryRoomChoiceStore(w http.ResponseWriter) (MemoryRoomChoiceStore, bool) {
	return storeOrUnavailable[MemoryRoomChoiceStore](h, w, "memory room choices unavailable")
}

func (h *Handler) handleGetMemoryRoomChoices(w http.ResponseWriter, r *http.Request) {
	// See the release policy above registerMemoryRoomChoiceRoutes: the picks are
	// a selection over content the kill switch takes down, and the client keeps
	// its local mirror when this read is refused.
	if !h.requireReleaseFeature(w, r, featureflags.MemoryRooms) {
		return
	}
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	store, ok := h.memoryRoomChoiceStore(w)
	if !ok {
		return
	}
	choices, err := store.ListMemoryRoomChoices(
		r.Context(),
		owner,
		getCap(r, maxMemoryRoomChoicesPush),
	)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, memoryRoomChoicesOnlyResponse{Choices: choices})
}

func (h *Handler) handlePutMemoryRoomChoices(w http.ResponseWriter, r *http.Request) {
	// First statement on purpose: the refusal has to land before any row does.
	// A 503 is retryable client-side, so the learner's unpushed picks survive
	// the outage instead of being lost.
	if !h.requireReleaseFeature(w, r, featureflags.MemoryRooms) {
		return
	}
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	store, ok := h.memoryRoomChoiceStore(w)
	if !ok {
		return
	}
	var body struct {
		Choices []MemoryRoomChoiceDTO `json:"choices"`
	}
	if !decodeMemoryRoomChoices(w, r, &body) {
		return
	}
	// An empty push is a no-op, not an error: the client converge-pushes on every
	// load, and a non-retryable 400 there would leave the store permanently dirty.
	if len(body.Choices) == 0 {
		httputil.WriteJSON(w, http.StatusOK, memoryRoomChoicesOnlyResponse{Choices: []MemoryRoomChoiceDTO{}})
		return
	}
	if len(body.Choices) > maxMemoryRoomChoicesPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many choices")
		return
	}
	// Partial success, for the same reason the memory-cards endpoint does it: the
	// client pushes its whole set, so all-or-nothing would let one bad row block
	// every other pick from ever syncing.
	now := time.Now().UTC()
	seen := make(map[string]bool, len(body.Choices))
	accepted := make([]MemoryRoomChoiceDTO, 0, len(body.Choices))
	rejected := make([]map[string]string, 0)
	for i := range body.Choices {
		choice := body.Choices[i]
		if err := normalizeMemoryRoomChoice(&choice, now); err != nil {
			rejected = append(rejected, map[string]string{
				"itemId": body.Choices[i].ItemID,
				"reason": err.Error(),
			})
			continue
		}
		if seen[choice.ItemID] {
			rejected = append(rejected, map[string]string{
				"itemId": choice.ItemID,
				"reason": "duplicate itemId",
			})
			continue
		}
		seen[choice.ItemID] = true
		accepted = append(accepted, choice)
	}
	if len(accepted) == 0 {
		httputil.WriteJSON(w, http.StatusBadRequest, rejectedErrorResponse{
			Error:    "no valid choices",
			Rejected: rejected,
		})
		return
	}
	if h.memoryRoomItems != nil {
		itemIDs := make([]string, len(accepted))
		for i, c := range accepted {
			itemIDs[i] = c.ItemID
		}
		locked, err := h.itemLockVerdictsChecked(r.Context(), ownerProfile, itemIDs)
		if err != nil {
			h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
			return
		}
		unlocked := make([]MemoryRoomChoiceDTO, 0, len(accepted))
		for _, c := range accepted {
			if !locked[c.ItemID] {
				unlocked = append(unlocked, c)
				continue
			}
			rejected = append(rejected, map[string]string{
				"itemId": c.ItemID,
				"reason": "locked",
			})
		}
		accepted = unlocked
		if len(accepted) == 0 {
			httputil.WriteJSON(w, http.StatusOK, memoryRoomChoicesWriteResponse{Choices: []MemoryRoomChoiceDTO{}, Rejected: rejected})
			return
		}
	}
	choices, err := store.UpsertMemoryRoomChoices(r.Context(), owner, accepted)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, memoryRoomChoicesWriteResponse{Choices: choices, Rejected: rejected})
}

func decodeMemoryRoomChoices(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryRoomChoicesReqBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		}
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return false
	}
	return true
}

func normalizeMemoryRoomChoice(choice *MemoryRoomChoiceDTO, now time.Time) error {
	if strings.ContainsRune(choice.ItemID, 0) || strings.ContainsRune(choice.RoomID, 0) {
		return errors.New("ids must not contain NUL")
	}
	choice.ItemID = canonicalItemID(choice.ItemID)
	choice.RoomID = strings.TrimSpace(choice.RoomID)
	if strings.ContainsRune(choice.ItemID, 0) || strings.ContainsRune(choice.RoomID, 0) {
		return errors.New("ids must not contain NUL")
	}
	if n := utf8.RuneCountInString(choice.ItemID); n < 1 || n > 200 {
		return errors.New("itemId must contain 1 to 200 characters")
	}
	if !memoryRoomIDPattern.MatchString(choice.RoomID) {
		return fmt.Errorf("choice %q roomId must be a slug of 1 to 80 characters", choice.ItemID)
	}
	if err := validateMemoryCardTime(choice.ChosenAt, now); err != nil {
		return fmt.Errorf("choice %q chosenAt %w", choice.ItemID, err)
	}
	choice.ChosenAt = choice.ChosenAt.UTC()
	choice.UpdatedAt = time.Time{}
	return nil
}

package learning

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// depthRoomsJSON is the published depth rooms: each item's room doors with the
// turn, code, facts and probes they lay over their scene, plus the standalone
// solutions. web/scripts/generators/export-depth-rooms.mts writes it from the
// authoring modules as a production build reads them, joined to each room's
// v3.1 spec in linear-memory-language: the spec's causal-inference chain,
// and its publication state (only a `published` spec is served as verified; a
// `test` spec is served as unreviewed; a room without a spec fails the export).
// `npm --prefix web run check-depth-rooms` reports drift; check:generated runs
// it, re-reading the specs only when that checkout is present. The rooms are
// Pro, so they live here and not in a JS chunk every visitor downloads.
//
//go:embed depth_rooms.json
var depthRoomsJSON []byte

type depthRoomBook struct {
	Items   map[string]json.RawMessage `json:"items"`
	Aliases map[string]string          `json:"aliases"`
}

var (
	depthRoomBookOnce sync.Once
	depthRoomBookDoc  depthRoomBook
	depthRoomBookErr  error
)

// loadDepthRoomBook parses the embedded book once. A malformed export answers
// 503 on this route rather than taking down the other learning routes.
func loadDepthRoomBook() (*depthRoomBook, error) {
	depthRoomBookOnce.Do(func() {
		if err := json.Unmarshal(depthRoomsJSON, &depthRoomBookDoc); err != nil {
			depthRoomBookErr = fmt.Errorf("depth rooms: %w", err)
			return
		}
		for alias, owner := range depthRoomBookDoc.Aliases {
			if _, ok := depthRoomBookDoc.Items[owner]; !ok {
				depthRoomBookErr = fmt.Errorf("depth rooms: alias %q names no entry %q", alias, owner)
				return
			}
		}
	})
	return &depthRoomBookDoc, depthRoomBookErr
}

// The depth rooms are the Pro half of Memory House. The client opens them only
// for a viewer who holds `depth_rooms`, and this read asks the server's version
// of that question. Regular Memory Rooms stay open under `problem_scenes`
// (registerMemoryRoomChoiceRoutes). Like the room read, this route rides the
// `memory_rooms` release flag alone, and it declares Free because the route
// guard enforces only personalization: the billing check is depthRoomDenial,
// in the handler.
func (h *Handler) registerDepthRoomRoutes(free httproute.Router) {
	free.HandleFunc("GET /api/learn/depth-rooms/{itemId}", h.learnGated(h.handleGetDepthRooms))
}

func (h *Handler) handleGetDepthRooms(w http.ResponseWriter, r *http.Request) {
	// A refusal must not outlive the upgrade that lifts it.
	w.Header().Set("Cache-Control", "no-store")
	if !h.requireReleaseFeature(w, r, featureflags.MemoryRooms) {
		return
	}
	book, err := loadDepthRoomBook()
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "depth rooms unavailable")
		return
	}
	rawID := r.PathValue("itemId")
	requestedID := canonicalItemID(rawID)
	itemID := rawID
	if owner := book.Aliases[itemID]; owner != "" {
		itemID = owner
	} else if owner := book.Aliases[requestedID]; owner != "" {
		itemID = owner
	}
	viewer := h.optionalViewer(r)
	if code, msg := depthRoomDenial(r.Context(), h.engine, viewer); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	// Keep requestedID in scope cleanly via canonical lookup above.
	_ = requestedID
	entry, ok := book.Items[itemID]
	if !ok {
		// Every lesson and problem page asks; most items have no depth room.
		w.WriteHeader(http.StatusNoContent)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, entry)
}

// depthRoomDenial is the billing verdict for the depth rooms, as (code, msg)
// with 0 meaning open: guests receive 401, and signed-in viewers must hold
// `depth_rooms`. Content managers read them to review, as they read every room.
func depthRoomDenial(ctx context.Context, engine *entitlement.Engine, viewer *identitykit.Profile) (int, string) {
	if viewer != nil && viewer.CanEditContent() {
		return 0, ""
	}
	if code, msg := memoryRoomScenesDenial(ctx, engine, viewer); code != 0 {
		return code, msg
	}
	return entitlement.Require(ctx, engine, entitlementkit.ResolveOptions{
		ProfileID: viewer.ID, PlanID: viewer.PlanID,
		SubscriptionStatus: viewer.SubscriptionStatus, CurrentPeriodEnd: viewer.CurrentPeriodEnd,
		IsAdmin: viewer.HasStaffEntitlements(),
	}, entitlementkit.FlagDepthRooms)
}

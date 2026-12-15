package prep

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ItemAccessGate is the sole prep-to-content policy bridge. The content
// handler implements it with the same effective-plan engine as catalog reads.
type ItemAccessGate interface {
	ItemsLockedForProfileIDs(ctx context.Context, p *identitykit.Profile, ids []string) map[string]bool
}

func (h *Handler) SetItemAccessGate(gate ItemAccessGate) { h.itemGate = gate }

// checkedItemAccessGate is the optional half of ItemAccessGate that reports a
// failed catalog read, satisfied by *content.Handler.
type checkedItemAccessGate interface {
	ItemsLockedForProfileIDsChecked(ctx context.Context, p *identitykit.Profile, ids []string) (map[string]bool, error)
}

// lockedItems answers 503 when the gate cannot read the catalog. Folded into
// "every item locked", an outage refused a completion as a permanent 403 and
// served the plan with every item locked.
func (h *Handler) lockedItems(
	w http.ResponseWriter,
	ctx context.Context,
	p *identitykit.Profile,
	ids []string,
) (map[string]bool, bool) {
	if h.itemGate == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "item access unavailable")
		return nil, false
	}
	if checked, ok := h.itemGate.(checkedItemAccessGate); ok {
		locked, err := checked.ItemsLockedForProfileIDsChecked(ctx, p, ids)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "item access unavailable")
			return nil, false
		}
		return locked, true
	}
	return h.itemGate.ItemsLockedForProfileIDs(ctx, p, ids), true
}

func rejectLockedPrepItems(w http.ResponseWriter, ids []string, locked map[string]bool) bool {
	for _, id := range ids {
		isLocked, known := locked[id]
		if !known || isLocked {
			httputil.WriteErr(w, http.StatusForbidden, "item access denied")
			return true
		}
	}
	return false
}

func projectPrepPlan(plan *PrepPlan, locked map[string]bool) *PrepPlan {
	if plan == nil {
		return nil
	}
	projected := *plan
	projected.Items = make([]PrepPlanItem, len(plan.Items))
	for i, item := range plan.Items {
		isLocked, known := locked[item.ItemID]
		item.Locked = !known || isLocked
		projected.Items[i] = item
	}
	return &projected
}

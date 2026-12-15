package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// MemoryRoomItemGate reports whether the catalog paywall bars a viewer from an
// item, keyed by catalog item id. Satisfied by *content.Handler, and the same
// bridge prep.ItemAccessGate uses — the curated free set, the guest taste
// window, and explicit paywall rows all resolve through it.
type MemoryRoomItemGate interface {
	ItemsLockedForProfileIDs(ctx context.Context, p *identitykit.Profile, ids []string) map[string]bool
}

// SetMemoryRoomItemGate lets a room whose problem is free open without the
// problem_scenes entitlement. Without it the room endpoint is Pro-only, which
// left /learn/memory-rooms selling a feature no free account could sample.
func (h *Handler) SetMemoryRoomItemGate(gate MemoryRoomItemGate) { h.memoryRoomItems = gate }

// itemLockVerdicts resolves catalog access for item-bound learner state. It
// fails closed for a missing gate and for ids omitted from the gate response.
func (h *Handler) itemLockVerdicts(
	ctx context.Context, p *identitykit.Profile, ids []string,
) map[string]bool {
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		if id != "" {
			locked[id] = true
		}
	}
	if h.memoryRoomItems == nil || len(locked) == 0 {
		return locked
	}
	verdicts := h.memoryRoomItems.ItemsLockedForProfileIDs(ctx, p, ids)
	for id := range locked {
		if isLocked, known := verdicts[id]; known {
			locked[id] = isLocked
		}
	}
	return locked
}

// checkedItemGate is the optional half of MemoryRoomItemGate that reports a
// failed catalog read, satisfied by *content.Handler.
type checkedItemGate interface {
	ItemsLockedForProfileIDsChecked(ctx context.Context, p *identitykit.Profile, ids []string) (map[string]bool, error)
}

// itemLockVerdictsChecked is itemLockVerdicts for whole-collection sync writes:
// a catalog outage is an error (answer 503, the client retries) rather than a
// batch whose every row is silently dropped as locked.
func (h *Handler) itemLockVerdictsChecked(
	ctx context.Context, p *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	gate, ok := h.memoryRoomItems.(checkedItemGate)
	if !ok {
		return h.itemLockVerdicts(ctx, p, ids), nil
	}
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		if id != "" {
			locked[id] = true
		}
	}
	if len(locked) == 0 {
		return locked, nil
	}
	verdicts, err := gate.ItemsLockedForProfileIDsChecked(ctx, p, ids)
	if err != nil {
		return nil, err
	}
	for id := range locked {
		if isLocked, known := verdicts[id]; known {
			locked[id] = isLocked
		}
	}
	return locked, nil
}

// markItemGate is the optional read-tier half of MemoryRoomItemGate, satisfied
// by *content.Handler. Bookmarks and tags ask it instead of the practice lock:
// a learner may keep a mark on a problem whose page they can open, which on
// the Pro library (migration 306) is every reader.
type markItemGate interface {
	ItemsBarredForProfileIDs(ctx context.Context, p *identitykit.Profile, ids []string) map[string]bool
}

// markLockVerdicts resolves whether a mark may be kept on each item. Items the
// viewer can at least read are open; everything else follows itemLockVerdicts,
// including its fail-closed answers for a missing gate and unknown ids.
func (h *Handler) markLockVerdicts(
	ctx context.Context, p *identitykit.Profile, ids []string,
) map[string]bool {
	gate, ok := h.memoryRoomItems.(markItemGate)
	if !ok {
		return h.itemLockVerdicts(ctx, p, ids)
	}
	barred := make(map[string]bool, len(ids))
	for _, id := range ids {
		if id != "" {
			barred[id] = true
		}
	}
	if len(barred) == 0 {
		return barred
	}
	verdicts := gate.ItemsBarredForProfileIDs(ctx, p, ids)
	for id := range barred {
		if isBarred, known := verdicts[id]; known {
			barred[id] = isBarred
		}
	}
	return barred
}

// checkedMarkGate is the optional half of markItemGate that reports a failed
// catalog read, satisfied by *content.Handler.
type checkedMarkGate interface {
	ItemsBarredForProfileIDsChecked(ctx context.Context, p *identitykit.Profile, ids []string) (map[string]bool, error)
}

// markLockVerdictsChecked is markLockVerdicts for sync writes: a catalog outage
// is an error (answer 503) rather than every mark dropped as barred.
func (h *Handler) markLockVerdictsChecked(
	ctx context.Context, p *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	gate, ok := h.memoryRoomItems.(checkedMarkGate)
	if !ok {
		return h.markLockVerdicts(ctx, p, ids), nil
	}
	barred := make(map[string]bool, len(ids))
	for _, id := range ids {
		if id != "" {
			barred[id] = true
		}
	}
	if len(barred) == 0 {
		return barred, nil
	}
	verdicts, err := gate.ItemsBarredForProfileIDsChecked(ctx, p, ids)
	if err != nil {
		return nil, err
	}
	for id := range barred {
		if isBarred, known := verdicts[id]; known {
			barred[id] = isBarred
		}
	}
	return barred, nil
}

// memoryRoomItemFree reports whether ANY of the ids names a catalog item this
// viewer may already open, or a problem they have already paid to open. Fails
// CLOSED: a missing gate, an unknown id, and a locked id all read as "not
// free", so the entitlement denial stands.
func (h *Handler) memoryRoomItemFree(
	ctx context.Context, p *identitykit.Profile, ids ...string,
) bool {
	wanted := make([]string, 0, len(ids))
	for _, id := range ids {
		if id != "" {
			wanted = append(wanted, id)
		}
	}
	if len(wanted) == 0 {
		return false
	}
	locked := h.itemLockVerdicts(ctx, p, wanted)
	for _, id := range wanted {
		if !locked[id] {
			return true
		}
	}
	return h.memoryRoomProblemGranted(ctx, p, wanted)
}

// memoryRoomProblemGranted reports whether the viewer holds a live
// problem-scoped content grant naming one of these ids — a token unlock, an
// individual purchase, or an admin grant.
//
// The catalog gate above already consults the same grants: content's
// gateItemResolved maps a placement back to its problem before it denies. This
// is the second, narrower door, and it exists because that gate fails CLOSED on
// anything it cannot resolve — an id absent from the public catalog snapshot, a
// catalog read that errored, a gate that was never wired. Migration 240 sells
// problem_unlock as "the statement, every solution and alternative approach, its
// scenes, and its memory room", so "you paid a token and the room still refused
// you" is the one refusal this surface must never produce, least of all as the
// silent side effect of an unrelated outage.
//
// Both names the room answers to are offered, because the two sides key the
// grant differently: the client spends against the problem content id it opens
// the problem with, which for an aliased problem is the placement's plugin id
// rather than the canonical spec id.
//
// Only reached on the denial path, so an open room costs no extra resolve.
func (h *Handler) memoryRoomProblemGranted(
	ctx context.Context, p *identitykit.Profile, ids []string,
) bool {
	if h.engine == nil || p == nil || p.IsAnonymous {
		return false
	}
	res, err := h.engine.Resolve(ctx, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID,
		SubscriptionStatus: p.SubscriptionStatus, CurrentPeriodEnd: p.CurrentPeriodEnd,
		IsAdmin: p.HasStaffEntitlements(),
	})
	if err != nil || res == nil {
		return false
	}
	for _, id := range ids {
		if res.HasContent(entitlementkit.TokenTargetProblem, id) {
			return true
		}
	}
	return false
}

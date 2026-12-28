package admin

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/safe"
)

const erpSyncQueueCap = 512

type erpSyncDispatcher struct {
	mu      sync.Mutex
	wg      sync.WaitGroup
	pending map[string]struct{}
	queue   []string
	running bool
}

// CloseERPSync waits for any in-flight ERP profile sync drainer to finish.
func (h *Handler) CloseERPSync() {
	if h == nil {
		return
	}
	h.erpSyncState.wg.Wait()
}

// enqueueERPSync coalesces profile syncs onto one background drainer so bulk
// mutations never fan out hundreds of concurrent goroutines.
func (h *Handler) enqueueERPSync(profileID string) {
	if h == nil || h.erpSync == nil || h.profiles == nil || profileID == "" {
		return
	}
	h.erpSyncState.mu.Lock()
	if h.erpSyncState.pending == nil {
		h.erpSyncState.pending = make(map[string]struct{})
	}
	if _, exists := h.erpSyncState.pending[profileID]; exists {
		h.erpSyncState.mu.Unlock()
		return
	}
	if len(h.erpSyncState.queue) >= erpSyncQueueCap {
		h.erpSyncState.mu.Unlock()
		slog.Warn("admin: erp sync queue full; dropping profile sync", "profile_id", profileID)
		return
	}
	h.erpSyncState.pending[profileID] = struct{}{}
	h.erpSyncState.queue = append(h.erpSyncState.queue, profileID)
	start := !h.erpSyncState.running
	if start {
		h.erpSyncState.running = true
	}
	h.erpSyncState.mu.Unlock()
	if start {
		safe.GoWG(context.Background(), &h.erpSyncState.wg, "admin.erp_sync", func(context.Context) {
			h.drainERPSync()
		})
	}
}

func (h *Handler) drainERPSync() {
	for {
		h.erpSyncState.mu.Lock()
		if len(h.erpSyncState.queue) == 0 {
			h.erpSyncState.running = false
			h.erpSyncState.mu.Unlock()
			return
		}
		pid := h.erpSyncState.queue[0]
		h.erpSyncState.queue[0] = ""
		h.erpSyncState.queue = h.erpSyncState.queue[1:]
		if len(h.erpSyncState.queue) == 0 {
			h.erpSyncState.queue = h.erpSyncState.queue[:0]
		}
		delete(h.erpSyncState.pending, pid)
		syncFn := h.erpSync
		profiles := h.profiles
		h.erpSyncState.mu.Unlock()
		if syncFn == nil || profiles == nil {
			continue
		}
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		if p, err := profiles.ProfileByID(ctx, pid); err == nil && p != nil {
			syncFn(ctx, p.ID, p.Email, p.DisplayName)
		}
		cancel()
	}
}

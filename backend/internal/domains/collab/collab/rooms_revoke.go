package collab

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

var defaultRevokeClient = egress.NewClient(egress.Options{Name: "collab_relay_revoke", Timeout: relayRevokeTimeout})

// RevokeDocument asks the relay to re-check every live connection to doc now.
// Its sweep runs once a minute, so an ended interview, a kick, a lock or a
// closed board otherwise reached a connected peer up to a minute late, and a
// modified client kept writing meanwhile. Best-effort and asynchronous: the
// sweep still catches anything this misses.
//
// Requests for one document coalesce: while one runs, and for revokeSpacing
// after it, further requests fold into a single trailing one, which reads the
// state as it is then. Each re-check is an authz call per live connection on
// the loopback budget every room shares, and the relay closes a connection
// whose re-check is refused, so one host toggling a lock in a loop must not
// spend it for everyone.
func (h *Handler) RevokeDocument(doc string) {
	if h == nil || strings.TrimSpace(doc) == "" {
		return
	}
	if Secret() == "" || h.relayRevokeURL() == "" {
		return
	}
	h.closeMu.Lock()
	if h.closed {
		h.closeMu.Unlock()
		return
	}
	if !h.revokes.want(doc, struct{}{}) {
		h.closeMu.Unlock()
		return
	}
	spacing := revokeSpacing
	safe.GoWG(context.Background(), &h.revokeWG, "collab.revoke_document", func(context.Context) {
		for {
			h.revokes.take(doc)
			h.sendRevoke(doc)
			timer := time.NewTimer(spacing)
			select {
			case <-timer.C:
			case <-h.stopCh():
				timer.Stop()
				_ = h.revokes.done(doc)
				return
			}
			if h.revokes.done(doc) {
				return
			}
		}
	})
	h.closeMu.Unlock()
}

// revokeSpacing is the least time between two relay re-checks of one
// document. A variable so a test can shrink it.
var revokeSpacing = 2 * time.Second

// EvictDocument asks the Hocuspocus relay to disconnect live peers, discard
// pending debounced writes, and evict doc from memory after its backing record
// was deleted (so a pending flush cannot resurrect the deleted Yjs row).
func (h *Handler) EvictDocument(doc string) {
	if h == nil || strings.TrimSpace(doc) == "" {
		return
	}
	if Secret() == "" || h.relayRevokeURL() == "" {
		return
	}
	h.closeMu.Lock()
	if h.closed {
		h.closeMu.Unlock()
		return
	}
	safe.GoWG(context.Background(), &h.revokeWG, "collab.evict_document", func(context.Context) {
		payload := map[string]any{"document": doc, "evict": true}
		for attempt := 0; attempt < 3; attempt++ {
			if h.sendRevokePayload(payload) {
				return
			}
			if attempt < 2 {
				timer := time.NewTimer(time.Duration(attempt+1) * 200 * time.Millisecond)
				select {
				case <-timer.C:
				case <-h.stopCh():
					timer.Stop()
					return
				}
			}
		}
		telemetry.Failure(context.Background(), "collab.evict_document", errors.New("relay eviction failed after retries"))
	})
	h.closeMu.Unlock()
}

func (h *Handler) sendRevoke(doc string) {
	_ = h.sendRevokePayload(map[string]any{"document": doc})
}

func (h *Handler) sendRevokePayload(payload map[string]any) bool {
	secret, url := Secret(), h.relayRevokeURL()
	if secret == "" || url == "" {
		return false
	}
	body, _ := json.Marshal(payload)
	ctx, cancel := context.WithTimeout(context.Background(), relayRevokeTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Collab-Secret", secret)
	res, err := h.httpClient().Do(req)
	if err != nil {
		slog.Warn("collab: relay revoke failed", "error", err)
		return false
	}
	defer res.Body.Close()
	// Drained so the connection is reused: a lock toggled in a loop otherwise
	// opened a fresh one per re-check.
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 4<<10))
	// A relay that refuses (a rotated secret, a wrong URL) left every
	// revocation to its minute-long sweep without a word in the log.
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		slog.Warn("collab: relay refused revoke", "status", res.StatusCode)
		return false
	}
	return true
}

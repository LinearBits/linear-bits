package hub

import (
	"sync"
	"time"
)

const (
	// IssuedCodeTTL is how long a code minted for a signed-in caller stays
	// reserved for them. Binding happens right after minting, so this only has
	// to outlast a slow interview create; once bound, the interview row itself
	// is the record of ownership.
	IssuedCodeTTL = 30 * time.Minute
	// maxIssuedCodes bounds the reservation map. /new is rate limited per IP,
	// but many IPs together could still grow it without a cap.
	maxIssuedCodes = 10_000
	// maxIssuedCodesPerIssuer stops one account (behind many IPs) from filling
	// the map and evicting everyone else's live reservations: past it, that
	// issuer's own oldest reservation goes instead.
	maxIssuedCodesPerIssuer = 50
)

type issuedCode struct {
	issuer string
	at     time.Time
}

// issuedCodes remembers which signed-in profile /new minted each code for, so
// the interview API can refuse to bind a code nobody handed the caller — the
// squat where someone binds a guessed or leaked code before its owner opens
// the room. Guest codes are never recorded; guest rooms do not need it.
type issuedCodes struct {
	mu       sync.Mutex
	byCode   map[string]issuedCode
	byIssuer map[string]int
	now      func() time.Time
}

// deleteLocked removes code and keeps the per-issuer count in step.
func (c *issuedCodes) deleteLocked(code string) {
	entry, ok := c.byCode[code]
	if !ok {
		return
	}
	delete(c.byCode, code)
	if n := c.byIssuer[entry.issuer] - 1; n > 0 {
		c.byIssuer[entry.issuer] = n
	} else {
		delete(c.byIssuer, entry.issuer)
	}
}

// evictIssuerOldestLocked drops issuer's expired reservations, then its oldest.
func (c *issuedCodes) evictIssuerOldestLocked(issuer string, now time.Time) {
	var oldestCode string
	var oldestAt time.Time
	for code, entry := range c.byCode {
		if entry.issuer != issuer {
			continue
		}
		if now.Sub(entry.at) >= IssuedCodeTTL {
			c.deleteLocked(code)
			continue
		}
		if oldestCode == "" || entry.at.Before(oldestAt) {
			oldestCode, oldestAt = code, entry.at
		}
	}
	if c.byIssuer[issuer] >= maxIssuedCodesPerIssuer && oldestCode != "" {
		c.deleteLocked(oldestCode)
	}
}

func (c *issuedCodes) clock() time.Time {
	if c.now != nil {
		return c.now()
	}
	return time.Now()
}

// remember reserves code for issuer. It returns false when code is already
// reserved for someone else, so the caller can mint another.
func (c *issuedCodes) remember(code, issuer string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := c.clock()
	if c.byCode == nil {
		c.byCode = make(map[string]issuedCode)
	}
	if c.byIssuer == nil {
		c.byIssuer = make(map[string]int)
	}
	if prev, ok := c.byCode[code]; ok && now.Sub(prev.at) < IssuedCodeTTL && prev.issuer != issuer {
		return false
	}
	c.deleteLocked(code)
	if c.byIssuer[issuer] >= maxIssuedCodesPerIssuer {
		c.evictIssuerOldestLocked(issuer, now)
	}
	if len(c.byCode) >= maxIssuedCodes {
		c.evictLocked(now)
	}
	c.byCode[code] = issuedCode{issuer: issuer, at: now}
	c.byIssuer[issuer]++
	return true
}

// evictLocked drops every expired reservation and, if the map is still full,
// the oldest one. Oldest-first eviction only ever costs a slow binder their
// reservation; it never hands a code to someone else.
func (c *issuedCodes) evictLocked(now time.Time) {
	var oldestCode string
	var oldestAt time.Time
	for code, entry := range c.byCode {
		if now.Sub(entry.at) >= IssuedCodeTTL {
			c.deleteLocked(code)
			continue
		}
		if oldestCode == "" || entry.at.Before(oldestAt) {
			oldestCode, oldestAt = code, entry.at
		}
	}
	if len(c.byCode) >= maxIssuedCodes && oldestCode != "" {
		c.deleteLocked(oldestCode)
	}
}

func (c *issuedCodes) issuer(code string) (string, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.byCode[code]
	if !ok {
		return "", false
	}
	if c.clock().Sub(entry.at) >= IssuedCodeTTL {
		c.deleteLocked(code)
		return "", false
	}
	return entry.issuer, true
}

func (c *issuedCodes) size() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.byCode)
}

// FreshCodeFor mints a code like FreshCode and, for a signed-in issuer,
// reserves it to them for IssuedCodeTTL. An empty issuer (a guest) gets an
// unreserved code, exactly as FreshCode does.
func (h *Hub) FreshCodeFor(issuer string) string {
	for {
		code := h.FreshCode()
		if issuer == "" || h.issued.remember(code, issuer) {
			return code
		}
	}
}

// IssuedTo reports which profile a still-reserved code was minted for.
func (h *Hub) IssuedTo(code string) (issuer string, ok bool) {
	return h.issued.issuer(code)
}

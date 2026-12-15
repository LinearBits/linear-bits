package learning

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type guestImportReplayEntry struct {
	bodyHash string
	payload  map[string]any
	at       time.Time
}

type guestImportReplayCache struct {
	mu      sync.Mutex
	entries map[string]guestImportReplayEntry
	pruner  cachePruner
}

func (h *Handler) guestImportCache() *guestImportReplayCache {
	h.guestImportOnce.Do(func() { h.guestImportReplay = &guestImportReplayCache{} })
	return h.guestImportReplay
}

// guestImportReplayTTL bounds the in-memory replay fallback; the key is
// caller-supplied, so entries must expire and the map must stay capped.
const guestImportReplayTTL = 24 * time.Hour

func guestImportIdempotencyKey(r *http.Request) string {
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if len(key) < 8 || len(key) > 128 {
		return ""
	}
	for _, r := range key {
		if r > unicode.MaxASCII || !unicode.IsPrint(r) {
			return ""
		}
	}
	return key
}

// Keep this aligned with transport/http's default request ceiling; the handler
// repeats the bound so direct use cannot bypass it.
const maxGuestImportRequestSize = 2 << 20

// guestImportWindow is how long after signup an account may merge a guest
// device. Guest import is a one-time migration (ErrGuestImportAlreadyUsed);
// the window stops a long-lived account from using it as a bulk write path.
// Identity records no signup time, so the window runs from the later of the
// profile's creation and its email verification (a guest upgraded in place
// keeps its guest-era created_at; verifying the email reopens the window).
const guestImportWindow = 14 * 24 * time.Hour

func guestImportWindowOpen(p *identitykit.Profile, now time.Time) bool {
	if p == nil || p.CreatedAt.IsZero() {
		return true
	}
	anchor := p.CreatedAt
	if p.EmailVerifiedAt != nil && p.EmailVerifiedAt.After(anchor) {
		anchor = *p.EmailVerifiedAt
	}
	return now.Sub(anchor) <= guestImportWindow
}

// serverGuestImportKey keys an import sent without an Idempotency-Key, so it
// still records the replay row the once-per-account rule reads.
func serverGuestImportKey() (key, bodyHash string, err error) {
	id, err := database.NewUUID()
	if err != nil {
		return "", "", err
	}
	key = "server:" + id
	sum := sha256.Sum256([]byte(key))
	return key, hex.EncodeToString(sum[:]), nil
}

// handleGuestImport atomically merges a guest device snapshot into the signed-in
// account (idempotent upserts). Replaces N sequential client creates on migrate.
func (h *Handler) handleGuestImport(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	r.Body = http.MaxBytesReader(w, r.Body, maxGuestImportRequestSize)
	var body guestImportBody
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(&body); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "guest import too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "guest import too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if code, msg := body.validate(); code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	idemKey := guestImportIdempotencyKey(r)
	bodyHash := guestImportBodyHash(body)
	if idemKey != "" && bodyHash != "" {
		if store, ok := h.repo.(GuestImportReplayStore); ok {
			hash, payload, found, err := store.LookupGuestImportReplay(r.Context(), owner, idemKey)
			if err != nil {
				h.writeErr(w, r, err, http.StatusInternalServerError, "idempotency lookup failed")
				return
			}
			if found {
				if hash != bodyHash {
					httputil.WriteErr(w, http.StatusConflict, "idempotency key reused with a different body")
					return
				}
				httputil.WriteJSON(w, http.StatusOK, payload)
				return
			}
		} else {
			cache := h.guestImportCache()
			cache.mu.Lock()
			if cache.entries != nil {
				if replay, ok := cache.entries[owner+"\x00"+idemKey]; ok &&
					time.Since(replay.at) < guestImportReplayTTL {
					cache.mu.Unlock()
					if replay.bodyHash != bodyHash {
						httputil.WriteErr(w, http.StatusConflict, "idempotency key reused with a different body")
						return
					}
					httputil.WriteJSON(w, http.StatusOK, replay.payload)
					return
				}
			}
			cache.mu.Unlock()
		}
	}
	if !guestImportWindowOpen(ownerProfile, time.Now().UTC()) {
		httputil.WriteErr(w, http.StatusConflict, "guest import window closed")
		return
	}
	ctx, cancel := guestImportContext(r)
	defer cancel()
	body.clampFutureClocks(time.Now().UTC())
	snapshot := body.snapshot()
	if err := prepareImportedReviews(snapshot.Reviews); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	// A catalog outage is not a paywall: answer 503 before anything is written
	// (the replay row included), so the client's retry imports in full instead
	// of replaying a 200 that dropped every gated row as locked.
	itemLocked, err := h.itemLockVerdictsChecked(ctx, ownerProfile, guestImportCatalogItemIDs(snapshot))
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	// Bookmarks and tags follow PUT/PATCH /api/bookmarks and /api/problem-tags:
	// a mark may sit on any item the account can read, not only one it can
	// practice, or signing up erases the guest's marks on Pro-library problems.
	markLocked, err := h.markLockVerdictsChecked(ctx, ownerProfile, guestImportMarkItemIDs(snapshot))
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	problemLocked, err := h.guestImportProblemLocks(ctx, ownerProfile, guestImportProblemIDs(snapshot))
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	// Honour the same paywall / published filters as PUT /api/progress and
	// PUT /api/reads — guest import must not forge locked-problem counters or
	// lesson-read completion for arbitrary item ids.
	snapshot.Progress = filterGuestImportProgress(
		snapshot.Progress, problemLocked, h.problemGate != nil && h.canSyncDojoProgress(ctx, ownerProfile),
	)
	snapshot.Notes = filterGuestImportNotes(snapshot.Notes, itemLocked)
	snapshot.Bookmarks = filterGuestImportBookmarks(snapshot.Bookmarks, markLocked)
	snapshot.ProblemTags = filterGuestImportProblemTags(snapshot.ProblemTags, markLocked)
	snapshot.Enrollments = filterGuestImportEnrollmentPositions(snapshot.Enrollments, itemLocked)
	filteredReads, err := h.filterGuestImportReads(ctx, ownerProfile, snapshot.Reads)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "load reads failed")
		return
	}
	snapshot.Reads = filteredReads
	snapshot.Reviews = filterGuestImportReviews(snapshot.Reviews, problemLocked)
	snapshot.TypeAlong = filterGuestImportTypeAlong(snapshot.TypeAlong, itemLocked)
	snapshot.MemoryCards = filterGuestImportMemoryCards(snapshot.MemoryCards, problemLocked)
	snapshot.MemoryRoomChoices = filterGuestImportMemoryRoomChoices(
		snapshot.MemoryRoomChoices, itemLocked,
	)
	if len(snapshot.Progress) > 0 {
		progressIDs := make([]string, len(snapshot.Progress))
		for i, item := range snapshot.Progress {
			progressIDs[i] = item.ProblemID
		}
		existingProgress, err := h.existingProgressForSoftLatch(ctx, owner, progressIDs)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "load progress failed")
			return
		}
		storedProgress := progressCounterIndex(existingProgress)
		snapshot.Progress, err = h.capNewDojoRows(ctx, owner, snapshot.Progress, storedProgress)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "load progress failed")
			return
		}
		snapshot.Progress = softLatchProgressCounters(
			snapshot.Progress, storedProgress,
		)
	}
	if len(snapshot.Reviews) > 0 {
		reviewIDs := make([]string, len(snapshot.Reviews))
		for i, card := range snapshot.Reviews {
			reviewIDs[i] = card.ProblemID
		}
		existing, err := h.existingReviewsForSoftLatch(ctx, owner, reviewIDs)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "load reviews failed")
			return
		}
		repsIndex := reviewRepsIndex(existing)
		// Import the first cap's worth of new cards instead of failing the whole
		// import (notes, progress, bookmarks with it); the rest stay in the
		// device's deck and drain through PUT /api/reviews afterwards.
		snapshot.Reviews, _ = deferExcessNewReviewCards(
			snapshot.Reviews, repsIndex, maxNewReviewCardsPerSync,
		)
		snapshot.Reviews = clampSyncReviewReps(snapshot.Reviews, repsIndex)
		snapshot.Reviews = prepareSyncReviewSchedule(
			snapshot.Reviews, reviewCardIndex(existing), time.Now().UTC(),
		)
	}
	if len(snapshot.TypeAlong) > 0 {
		if store, ok := h.repo.(typeAlongStore); ok {
			pushedIDs := make([]string, len(snapshot.TypeAlong))
			for i, item := range snapshot.TypeAlong {
				pushedIDs[i] = item.ItemID
			}
			existingTypeAlong, err := existingTypeAlongForSoftLatch(ctx, store, owner, pushedIDs)
			if err != nil {
				h.writeErr(w, r, err, http.StatusInternalServerError, "load type-along failed")
				return
			}
			snapshot.TypeAlong = softLatchTypeAlongProgress(
				snapshot.TypeAlong, typeAlongProgressIndex(existingTypeAlong),
			)
		}
	}
	out := map[string]any{"ok": true, "importedAt": time.Now().UTC().Format(time.RFC3339Nano)}

	// One transaction when the store supports it: a migration that fails halfway
	// used to leave the account with some sections imported and others not, and
	// the client had no way to tell which. Non-atomic section-by-section fallback
	// is refused — production always wires GuestSnapshotImporter.
	if replayImp, ok := h.repo.(GuestSnapshotReplayImporter); ok {
		replayKey, replayHash := idemKey, bodyHash
		if replayKey == "" || replayHash == "" {
			var keyErr error
			if replayKey, replayHash, keyErr = serverGuestImportKey(); keyErr != nil {
				h.writeErr(w, r, keyErr, http.StatusInternalServerError, "import failed")
				return
			}
		}
		counts, replayed, err := replayImp.ImportGuestSnapshotWithReplay(
			ctx, owner, snapshot, replayKey, replayHash, out,
		)
		if err != nil {
			if errors.Is(err, ErrGuestImportIdempotencyConflict) {
				httputil.WriteErr(w, http.StatusConflict, "idempotency key reused with a different body")
				return
			}
			if errors.Is(err, ErrGuestImportAlreadyUsed) {
				httputil.WriteErr(w, http.StatusConflict, "guest import already used")
				return
			}
			h.writeErr(w, r, err, http.StatusInternalServerError, "import failed")
			return
		}
		if replayed != nil {
			httputil.WriteJSON(w, http.StatusOK, replayed)
			return
		}
		for section, n := range counts {
			out[section] = n
		}
		httputil.WriteJSON(w, http.StatusOK, out)
		return
	}

	importer, ok := h.repo.(GuestSnapshotImporter)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "guest import unavailable")
		return
	}
	counts, err := importer.ImportGuestSnapshot(ctx, owner, snapshot)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "import failed")
		return
	}
	for section, n := range counts {
		out[section] = n
	}
	if idemKey != "" && bodyHash != "" {
		cache := h.guestImportCache()
		cache.mu.Lock()
		if cache.entries == nil {
			cache.entries = map[string]guestImportReplayEntry{}
		}
		now := time.Now()
		replayKey := owner + "\x00" + idemKey
		evictForInsert(cache.entries, replayKey, now, func(e guestImportReplayEntry) time.Time {
			return e.at.Add(guestImportReplayTTL)
		})
		cache.entries[replayKey] = guestImportReplayEntry{
			bodyHash: bodyHash,
			payload:  out,
			at:       now,
		}
		scheduleCachePrune(&cache.pruner, &cache.mu, &cache.entries,
			func(e guestImportReplayEntry) time.Time { return e.at.Add(guestImportReplayTTL) })
		cache.mu.Unlock()
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

// guestImportWriteBudget bounds a detached import whose request carried no
// deadline. The transport's route timer (guestImportRouteTimeout) normally
// supplies one.
const guestImportWriteBudget = 60 * time.Second

// guestImportContext is the import's context once the body is accepted: the
// request's deadline without its cancellation. A browser that gives up (its own
// timeout, a closed tab, the same-origin proxy restarting) used to cancel the
// transaction mid-write, and every retry of a large guest store was rolled back
// the same way, so the account never received it. The idempotency replay
// answers the retry once this run commits.
func guestImportContext(r *http.Request) (context.Context, context.CancelFunc) {
	detached := context.WithoutCancel(r.Context())
	if deadline, ok := r.Context().Deadline(); ok {
		return context.WithDeadline(detached, deadline)
	}
	return context.WithTimeout(detached, guestImportWriteBudget)
}

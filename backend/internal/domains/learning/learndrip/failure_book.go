package learndrip

import (
	"sync"
	"time"
)

// sendFailure is what the worker remembers about a recipient it could not reach.
type sendFailure struct {
	attempts int
	retryAt  time.Time
}

const maxFailureBookEntries = 4096

// failureBook remembers recipients whose sends failed. A send that failed for
// one address (a mailbox the provider refuses) used to be retried on every tick
// with nothing to stop it, and because a page is the OLDEST due rows, enough of
// them at the head starved everyone behind. A failed recipient now waits out a
// doubling delay, and after maxSendAttempts is left alone.
//
// Entries are partitioned by step so held(step) avoids scanning unrelated steps,
// and bounded by maxFailureBookEntries (evicting expired retries first).
type failureBook struct {
	mu     sync.Mutex
	byStep map[string]map[string]sendFailure
	total  int
}

// held lists the profiles of step that this pass must leave out of its page:
// those still waiting out a retry delay and those given up on. The slice is never
// nil, because the query treats a NULL array as excluding every row.
func (b *failureBook) held(step string, now time.Time) []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	held := []string{}
	for profileID, failure := range b.byStep[step] {
		if failure.attempts >= maxSendAttempts || failure.retryAt.After(now) {
			held = append(held, profileID)
		}
	}
	return held
}

// failed records one more failed send and reports how many there have been and
// whether the recipient is now given up on.
func (b *failureBook) failed(step, profileID string, now time.Time) (attempts int, givenUp bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.byStep == nil {
		b.byStep = map[string]map[string]sendFailure{}
	}
	stepMap := b.byStep[step]
	if stepMap == nil {
		stepMap = map[string]sendFailure{}
		b.byStep[step] = stepMap
	}
	failure, exists := stepMap[profileID]
	if !exists && b.total >= maxFailureBookEntries {
		b.evictLocked(now)
	}
	failure.attempts++
	failure.retryAt = now.Add(retryDelay(failure.attempts))
	stepMap[profileID] = failure
	if !exists {
		b.total++
	}
	return failure.attempts, failure.attempts >= maxSendAttempts
}

func (b *failureBook) evictLocked(now time.Time) {
	// Drop expired retry entries first so permanently failed recipients stay held.
	for step, m := range b.byStep {
		for id, f := range m {
			if f.attempts < maxSendAttempts && !f.retryAt.After(now) {
				delete(m, id)
				b.total--
			}
		}
		if len(m) == 0 {
			delete(b.byStep, step)
		}
	}
	if b.total < maxFailureBookEntries {
		return
	}
	var oldestStep, oldestID string
	var oldestAt time.Time
	first := true
	for step, m := range b.byStep {
		for id, f := range m {
			if first || f.retryAt.Before(oldestAt) {
				oldestStep, oldestID, oldestAt, first = step, id, f.retryAt, false
			}
		}
	}
	if !first {
		delete(b.byStep[oldestStep], oldestID)
		b.total--
		if len(b.byStep[oldestStep]) == 0 {
			delete(b.byStep, oldestStep)
		}
	}
}

func (b *failureBook) delivered(step, profileID string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	stepMap := b.byStep[step]
	if stepMap == nil {
		return
	}
	if _, ok := stepMap[profileID]; ok {
		delete(stepMap, profileID)
		b.total--
		if len(stepMap) == 0 {
			delete(b.byStep, step)
		}
	}
}

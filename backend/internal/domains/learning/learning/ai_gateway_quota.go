package learning

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func (g *SafeLearningAIGateway) effectiveLimit(ctx context.Context, req LearningAIRequest) (int, error) {
	if req.DailyLimitSet {
		return req.DailyLimit, nil
	}
	if g.limitResolver != nil {
		return g.limitResolver(ctx, req)
	}
	return g.dailyLimit, nil
}

func (g *SafeLearningAIGateway) rollInMemoryDayLocked(day string) {
	if g.requestDay == day {
		return
	}
	g.requestDay = day
	g.usage = map[string]dailyUsage{}
	g.hints = map[string]int{}
	g.requests = map[string]bool{}
}

type inMemoryAIReservation struct {
	day, requestKey, hintKey string
}

func (g *SafeLearningAIGateway) validateRequestLocked(req LearningAIRequest) (inMemoryAIReservation, error) {
	r := inMemoryAIReservation{
		day:        g.now().UTC().Format("2006-01-02"),
		requestKey: req.OwnerID + "\x00" + req.RequestID,
	}
	g.rollInMemoryDayLocked(r.day)
	if g.requests[r.requestKey] {
		return r, ErrLearningAIRequestDuplicate
	}
	if req.Mode == "socratic_hint" {
		r.hintKey = req.OwnerID + "\x00" + req.ItemID
		if req.HintLevel < 1 || req.HintLevel > min(3, g.hints[r.hintKey]+1) {
			return r, ErrLearningAIHintProgression
		}
	}
	return r, nil
}

func (r inMemoryAIReservation) commitLocked(g *SafeLearningAIGateway) error {
	if len(g.requests) >= maxInMemoryAIStateEntries {
		return ErrLearningAIStateCapacity
	}
	if r.hintKey != "" {
		if _, exists := g.hints[r.hintKey]; !exists {
			if len(g.hints) >= maxInMemoryAIStateEntries {
				return ErrLearningAIStateCapacity
			}
			// Reserve the slot now. Only a successful response advances the hint.
			g.hints[r.hintKey] = 0
		}
	}
	g.requests[r.requestKey] = true
	return nil
}

func (r inMemoryAIReservation) rollback(g *SafeLearningAIGateway) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.requestDay != r.day {
		return
	}
	delete(g.requests, r.requestKey)
	if r.hintKey != "" && g.hints[r.hintKey] == 0 {
		delete(g.hints, r.hintKey)
	}
}

func (g *SafeLearningAIGateway) latchInMemory(req LearningAIRequest) (inMemoryAIReservation, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	r, err := g.validateRequestLocked(req)
	if err != nil {
		return r, err
	}
	return r, r.commitLocked(g)
}

func (g *SafeLearningAIGateway) guardInMemory(req LearningAIRequest) error {
	_, err := g.latchInMemory(req)
	return err
}

func (g *SafeLearningAIGateway) reserveMeteredInMemory(
	ctx context.Context,
	req LearningAIRequest,
	spend learningAIMeterSpend,
) (int, bool, error) {
	r, err := g.latchInMemory(req)
	if err != nil {
		return 0, false, err
	}
	remaining, ok, err := spend(ctx)
	if err != nil || !ok {
		r.rollback(g)
	}
	return remaining, ok, err
}

func (g *SafeLearningAIGateway) reserveInMemory(req LearningAIRequest, limit int) (int, bool, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	r, err := g.validateRequestLocked(req)
	if err != nil {
		return 0, false, err
	}
	usage, exists := g.usage[req.OwnerID]
	if usage.day != r.day {
		usage = dailyUsage{day: r.day}
	}
	if usage.count >= limit {
		return 0, false, nil
	}
	if !exists && len(g.usage) >= maxInMemoryAIStateEntries {
		return 0, false, ErrLearningAIStateCapacity
	}
	if err := r.commitLocked(g); err != nil {
		return 0, false, err
	}
	usage.count++
	g.usage[req.OwnerID] = usage
	return limit - usage.count, true, nil
}

func (g *SafeLearningAIGateway) releaseInMemory(req LearningAIRequest) {
	g.mu.Lock()
	defer g.mu.Unlock()
	day := g.now().UTC().Format("2006-01-02")
	g.rollInMemoryDayLocked(day)
	requestKey := req.OwnerID + "\x00" + req.RequestID
	if !g.requests[requestKey] {
		return
	}
	delete(g.requests, requestKey)
	usage := g.usage[req.OwnerID]
	if usage.day == day && usage.count > 0 {
		usage.count--
		g.usage[req.OwnerID] = usage
	}
}

func (g *SafeLearningAIGateway) commitHintsInMemory(req LearningAIRequest) error {
	if req.Mode != "socratic_hint" {
		return nil
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	hintKey := req.OwnerID + "\x00" + req.ItemID
	if _, exists := g.hints[hintKey]; !exists {
		if len(g.hints) >= maxInMemoryAIStateEntries {
			return ErrLearningAIStateCapacity
		}
		g.hints[hintKey] = 0
	}
	if req.HintLevel > g.hints[hintKey] {
		g.hints[hintKey] = req.HintLevel
	}
	return nil
}

func (g *SafeLearningAIGateway) remainingQuotaInMemory(ownerID string, limit int) int {
	g.mu.Lock()
	defer g.mu.Unlock()
	day := g.now().UTC().Format("2006-01-02")
	g.rollInMemoryDayLocked(day)
	usage := g.usage[ownerID]
	if usage.day != day {
		return limit
	}
	return max(0, limit-usage.count)
}

func (g *SafeLearningAIGateway) remainingQuota(
	ctx context.Context,
	req LearningAIRequest,
) (int, error) {
	if g.meterRemaining != nil {
		return g.meterRemaining(ctx, req)
	}
	limit, err := g.effectiveLimit(ctx, req)
	if err != nil {
		return 0, err
	}
	if limit < 0 {
		return 999999, nil
	}
	if g.safetyStore != nil {
		return g.safetyStore.RemainingLearningAIQuota(ctx, req.OwnerID, g.now().UTC(), limit)
	}
	if config.IsProduction() {
		return 0, nil
	}
	return g.remainingQuotaInMemory(req.OwnerID, limit), nil
}

func (g *SafeLearningAIGateway) reserve(
	ctx context.Context,
	req LearningAIRequest,
	citations []LearningAICitation,
) (int, bool, error) {
	limit, err := g.effectiveLimit(ctx, req)
	if err != nil {
		return 0, false, err
	}
	record := g.auditRecord(req, citations)

	// Meter-backed and unlimited requests still need the same durable duplicate
	// and Socratic progression checks as legacy daily-usage reservations.
	// Hint advancement is deferred until provider success.
	if g.meterSpender != nil && limit >= 0 {
		spend := func(spendCtx context.Context) (int, bool, error) {
			return g.meterSpender(spendCtx, req.OwnerID, learningAIMeterRef(req), limit)
		}
		if store, ok := g.safetyStore.(LearningAIMeteredRequestStore); ok {
			return store.ReserveLearningAIMeteredRequest(ctx, record, g.meterRefundFor(req), spend)
		}
		if config.IsProduction() && g.safetyStore == nil {
			return 0, false, nil
		}
		return g.reserveMeteredInMemory(ctx, req, spend)
	}
	if limit < 0 {
		if guard, ok := g.safetyStore.(LearningAIRequestGuard); ok {
			if err := guard.GuardLearningAIRequest(ctx, record); err != nil {
				return 0, false, err
			}
		} else if config.IsProduction() && g.safetyStore == nil {
			return 0, false, nil
		} else if err := g.guardInMemory(req); err != nil {
			return 0, false, err
		}
		return 999999, true, nil
	}
	if g.safetyStore != nil {
		return g.safetyStore.ReserveLearningAIRequest(ctx, record, limit)
	}
	if config.IsProduction() {
		return 0, false, nil
	}
	return g.reserveInMemory(req, limit)
}

// meterRefundFor returns the idempotent refund of req's meter unit, keyed by
// the attempt's meter ref, or nil when no refunder is wired.
func (g *SafeLearningAIGateway) meterRefundFor(req LearningAIRequest) learningAIMeterRefund {
	if g.meterRefunder == nil {
		return nil
	}
	return func(refundCtx context.Context) error {
		return g.meterRefunder(refundCtx, req.OwnerID, learningAIMeterRef(req))
	}
}

func (g *SafeLearningAIGateway) releaseReservation(
	ctx context.Context,
	req LearningAIRequest,
	citations []LearningAICitation,
) error {
	record := g.auditRecord(req, citations)
	limit, err := g.effectiveLimit(ctx, req)
	if err != nil {
		return err
	}
	// Mirror reserve(): metered spend only applies when the limit is finite.
	if g.meterSpender != nil && limit >= 0 {
		if store, ok := g.safetyStore.(LearningAIMeteredRequestStore); ok {
			return store.ReleaseLearningAIMeteredRequest(ctx, record, g.meterRefundFor(req))
		}
		if g.meterRefunder != nil {
			if err := g.meterRefunder(ctx, req.OwnerID, learningAIMeterRef(req)); err != nil {
				return err
			}
		}
		g.releaseInMemory(req)
		return nil
	}
	if releaser, ok := g.safetyStore.(LearningAIReservationReleaser); ok {
		return releaser.ReleaseLearningAIReservation(ctx, record)
	}
	g.releaseInMemory(req)
	return nil
}

func (g *SafeLearningAIGateway) commitHints(
	ctx context.Context,
	req LearningAIRequest,
	citations []LearningAICitation,
) error {
	if req.Mode != "socratic_hint" {
		return nil
	}
	record := g.auditRecord(req, citations)
	if committer, ok := g.safetyStore.(LearningAIHintCommitter); ok {
		return committer.CommitLearningAIHints(ctx, record)
	}
	return g.commitHintsInMemory(req)
}

func (g *SafeLearningAIGateway) releaseAfterFinalizeFailure(
	ctx context.Context,
	req LearningAIRequest,
	citations []LearningAICitation,
	cause error,
) error {
	cleanupCtx, cancel := context.WithTimeout(
		context.WithoutCancel(ctx), learningAIFinalizeTimeout,
	)
	defer cancel()
	if err := g.releaseReservation(cleanupCtx, req, citations); err != nil {
		return errors.Join(cause, err)
	}
	return cause
}

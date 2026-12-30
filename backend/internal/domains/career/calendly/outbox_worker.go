package calendly

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/shared/mail"
)

func (h *Handler) RunBookingEffectWorker(ctx context.Context) {
	if h == nil {
		return
	}
	queue, ok := h.repo.(bookingEffectQueue)
	if !ok {
		return
	}
	workerID := uuid.NewString()
	slog.InfoContext(ctx, "calendly: booking effect worker started")
	h.runBookingEffectPass(ctx, queue, workerID)
	ticker := time.NewTicker(bookingEffectTick)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			slog.InfoContext(ctx, "calendly: booking effect worker stopped")
			return
		case <-ticker.C:
			h.runBookingEffectPass(ctx, queue, workerID)
		}
	}
}

func (h *Handler) runBookingEffectPass(ctx context.Context, queue bookingEffectQueue, workerID string) {
	if ctx.Err() != nil {
		return
	}
	effects, err := queue.ClaimBookingEffects(ctx, workerID, bookingEffectBatch, bookingEffectLease)
	if err != nil {
		slog.WarnContext(ctx, "calendly: booking effect claim failed", "error", err)
		return
	}
	for _, effect := range effects {
		if ctx.Err() != nil {
			releaseCtx, releaseCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
			if deferErr := queue.DeferBookingEffect(releaseCtx, effect.ID, workerID, 0, "worker shutting down"); deferErr != nil {
				slog.WarnContext(ctx, "calendly: booking effect shutdown release failed", "effectId", effect.ID, "error", deferErr)
			}
			releaseCancel()
			continue
		}
		if err := queue.RenewBookingEffect(ctx, effect.ID, workerID, bookingEffectLease); err != nil {
			// Not ours any more (or the renewal itself failed): whoever holds the
			// row now delivers it, and an unrenewed row is reclaimed after expiry.
			slog.WarnContext(ctx, "calendly: booking effect lease not renewed, skipping", "effectId", effect.ID, "error", err)
			continue
		}
		dispatchCtx, cancel := context.WithTimeout(ctx, bookingEffectDispatchTimeout)
		err := h.dispatchBookingEffect(dispatchCtx, effect)
		cancel()
		if err == nil {
			completeCtx, completeCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
			if completeErr := queue.CompleteBookingEffect(completeCtx, effect.ID, workerID); completeErr != nil {
				slog.WarnContext(ctx, "calendly: booking effect completion failed", "effectId", effect.ID, "error", completeErr)
			}
			completeCancel()
			continue
		}
		if errors.Is(err, mail.ErrDailySendCap) {
			// The cap is a per-UTC-day count, so every retry before midnight is
			// refused too; walking the effect to the dead letter would lose the mail.
			now := time.Now().UTC()
			midnight := now.Truncate(24 * time.Hour).Add(24 * time.Hour)
			deferCtx, deferCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
			if deferErr := queue.DeferBookingEffect(deferCtx, effect.ID, workerID, midnight.Sub(now), err.Error()); deferErr != nil {
				slog.WarnContext(ctx, "calendly: booking effect deferral failed", "effectId", effect.ID, "error", deferErr)
			}
			deferCancel()
			slog.WarnContext(ctx, "calendly: booking effect held for the daily send cap", "effectId", effect.ID, "kind", effect.Kind)
			continue
		}
		if ctx.Err() != nil {
			releaseCtx, releaseCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
			if deferErr := queue.DeferBookingEffect(releaseCtx, effect.ID, workerID, 0, "worker shutting down"); deferErr != nil {
				slog.WarnContext(ctx, "calendly: booking effect shutdown release failed", "effectId", effect.ID, "error", deferErr)
			}
			releaseCancel()
			continue
		}
		deadLetter := effect.Attempts >= bookingEffectMaxAttempts || errors.Is(err, errPermanentDelivery)
		retryAfter := bookingEffectRetry(effect.Attempts)
		if failErr := queue.FailBookingEffect(ctx, effect.ID, workerID, retryAfter, err.Error(), deadLetter); failErr != nil {
			slog.WarnContext(ctx, "calendly: booking effect failure update failed", "effectId", effect.ID, "error", failErr)
		}
		if deadLetter {
			slog.ErrorContext(ctx, "calendly: booking effect dead-lettered", "effectId", effect.ID, "kind", effect.Kind, "error", err)
		} else {
			slog.WarnContext(ctx, "calendly: booking effect will retry", "effectId", effect.ID, "kind", effect.Kind, "attempt", effect.Attempts, "error", err)
		}
	}
}

func bookingEffectRetry(attempt int) time.Duration {
	if attempt < 1 {
		attempt = 1
	}
	delay := 5 * time.Second
	for i := 1; i < attempt && delay < 30*time.Minute; i++ {
		delay *= 2
	}
	if delay > 30*time.Minute {
		return 30 * time.Minute
	}
	return delay
}

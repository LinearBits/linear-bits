package erpbridge

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"time"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// RevenuePort is the ERP side of platform revenue.
type RevenuePort interface {
	PostPlatformRevenue(ctx context.Context, ev erp.PlatformRevenueEvent) (*erp.PlatformRevenuePosting, error)
	PlatformRevenueReady(ctx context.Context, tenantCode, companyCode string) error
}

// RevenueRefund is a recorded refund supplied by the billing domain (including
// partial refunds) with its actual refund timestamp and customer details.
type RevenueRefund struct {
	StripeRefundID string
	StripeChargeID string
	AmountCents    int64
	Currency       string
	OccurredAt     time.Time
	ProfileID      string
	Email          string
	DisplayName    string
}

// RevenueRefundFeed reads recorded refunds from the billing domain owner.
type RevenueRefundFeed interface {
	ListSucceededRefundsSince(ctx context.Context, since time.Time) ([]RevenueRefund, error)
}

// RevenuePosterConfig names the company that books platform revenue.
type RevenuePosterConfig struct {
	Enabled     bool
	TenantCode  string
	CompanyCode string
	// Since leaves out purchases made before it (zero: every purchase).
	Since      time.Time
	RefundFeed RevenueRefundFeed
}

type revenueStore interface {
	EnqueueRevenuePostings(ctx context.Context, since time.Time) (int64, error)
	DueRevenuePostings(ctx context.Context, limit int) ([]RevenuePosting, error)
	RevenueSourceOf(ctx context.Context, p RevenuePosting) (RevenueSource, error)
	MarkRevenuePosted(ctx context.Context, p RevenuePosting, invoiceID, invoiceNumber string) error
	MarkRevenueFailed(ctx context.Context, p RevenuePosting, cause string, retryAt time.Time) error
}

const (
	revenuePostInterval = time.Minute
	revenuePostBatch    = 50
	revenueRetryBase    = time.Minute
	revenueRetryMax     = 6 * time.Hour
)

// revenuePoster books Pad billing's money movements in the ERP company that
// keeps the platform's books. It reads billing's tables and its own ledger
// only, never the webhook path: billing stays the source of truth, and a
// posting that fails waits with backoff without touching what billing did.
type revenuePoster struct {
	erp   RevenuePort
	store revenueStore
	cfg   RevenuePosterConfig
	now   func() time.Time
	// ready is the last readiness verdict, logged when it changes.
	ready *bool
}

func newRevenuePoster(rt RevenuePort, store revenueStore, cfg RevenuePosterConfig) *revenuePoster {
	if rt == nil || store == nil || !cfg.Enabled {
		return nil
	}
	return &revenuePoster{erp: rt, store: store, cfg: cfg, now: time.Now}
}

// revenueRetryDelay doubles from a minute up to six hours.
func revenueRetryDelay(attempts int) time.Duration {
	delay := revenueRetryBase
	for i := 0; i < attempts && delay < revenueRetryMax; i++ {
		delay *= 2
	}
	return min(delay, revenueRetryMax)
}

func (p *revenuePoster) noteReadiness(err error) {
	ok := err == nil
	if p.ready != nil && *p.ready == ok {
		return
	}
	p.ready = &ok
	if ok {
		slog.Info("erpbridge: platform revenue poster active", "tenant", p.cfg.TenantCode, "company", p.cfg.CompanyCode)
		return
	}
	slog.Info("erpbridge: platform revenue poster idle until the ERP company exists", "tenant", p.cfg.TenantCode, "company", p.cfg.CompanyCode, "reason", err.Error())
}

// tick enqueues billing's new money movements and books what is due. It
// reports how many it booked.
func (p *revenuePoster) tick(ctx context.Context) (int, error) {
	if err := p.erp.PlatformRevenueReady(ctx, p.cfg.TenantCode, p.cfg.CompanyCode); err != nil {
		p.noteReadiness(err)
		if errors.Is(err, erp.ErrPlatformRevenueUnavailable) {
			return 0, nil
		}
		return 0, err
	}
	p.noteReadiness(nil)
	var refundSources map[string]RevenueSource
	if p.cfg.RefundFeed != nil {
		refunds, err := p.cfg.RefundFeed.ListSucceededRefundsSince(ctx, p.cfg.Since)
		if err != nil {
			return 0, err
		}
		if len(refunds) > 0 {
			type refundEnqueuer interface {
				EnqueueRefundPostings(ctx context.Context, refunds []RevenueRefund) (int64, error)
			}
			if enq, ok := p.store.(refundEnqueuer); ok {
				if _, err := enq.EnqueueRefundPostings(ctx, refunds); err != nil {
					return 0, err
				}
			}
			refundSources = make(map[string]RevenueSource, len(refunds))
			for _, rf := range refunds {
				refundSources[rf.StripeRefundID] = RevenueSource{
					ProfileID:   rf.ProfileID,
					Email:       rf.Email,
					DisplayName: rf.DisplayName,
				}
			}
		}
	}
	if p.cfg.RefundFeed != nil {
		type chargeOnlyEnqueuer interface {
			EnqueueChargePostings(ctx context.Context, since time.Time) (int64, error)
		}
		if chargeOnly, ok := p.store.(chargeOnlyEnqueuer); ok {
			if _, err := chargeOnly.EnqueueChargePostings(ctx, p.cfg.Since); err != nil {
				return 0, err
			}
		} else if _, err := p.store.EnqueueRevenuePostings(ctx, p.cfg.Since); err != nil {
			return 0, err
		}
	} else if _, err := p.store.EnqueueRevenuePostings(ctx, p.cfg.Since); err != nil {
		return 0, err
	}
	due, err := p.store.DueRevenuePostings(ctx, revenuePostBatch)
	if err != nil {
		return 0, err
	}
	type batchRevenueSourceStore interface {
		RevenueSourcesBySessions(ctx context.Context, sessions []string) (map[string]RevenueSource, error)
	}
	var prefetched map[string]RevenueSource
	if batchStore, ok := p.store.(batchRevenueSourceStore); ok && len(due) > 0 {
		sessions := make([]string, 0, len(due))
		seen := make(map[string]struct{}, len(due))
		for _, row := range due {
			sess := revenueSessionID(row)
			if _, dup := seen[sess]; dup {
				continue
			}
			seen[sess] = struct{}{}
			sessions = append(sessions, sess)
		}
		prefetched, err = batchStore.RevenueSourcesBySessions(ctx, sessions)
		if err != nil {
			return 0, err
		}
	}
	posted := 0
	for _, row := range due {
		if ctx.Err() != nil {
			return posted, ctx.Err()
		}
		var src RevenueSource
		if prefetched != nil {
			src = prefetched[revenueSessionID(row)]
		} else {
			src, err = p.store.RevenueSourceOf(ctx, row)
			if err != nil {
				return posted, err
			}
		}
		if src.ProfileID == "" && row.Kind == erp.PlatformRevenueRefund && refundSources != nil {
			if rfSrc, ok := refundSources[row.StripeObjectID]; ok {
				src = rfSrc
			}
		}
		booking, err := p.erp.PostPlatformRevenue(ctx, p.event(row, src))
		if errors.Is(err, erp.ErrPlatformRevenueUnavailable) {
			p.noteReadiness(err)
			return posted, nil
		}
		if err != nil {
			slog.WarnContext(ctx, "erpbridge: platform revenue posting failed; will retry",
				"stripe_object_id", row.StripeObjectID, "kind", row.Kind, "attempts", row.Attempts+1, "error", err)
			if markErr := p.store.MarkRevenueFailed(ctx, row, err.Error(), p.now().Add(revenueRetryDelay(row.Attempts))); markErr != nil {
				return posted, markErr
			}
			continue
		}
		if booking == nil {
			slog.WarnContext(ctx, "erpbridge: platform revenue posting returned nil booking; will retry",
				"stripe_object_id", row.StripeObjectID, "kind", row.Kind)
			if markErr := p.store.MarkRevenueFailed(ctx, row, "empty revenue booking response", p.now().Add(revenueRetryDelay(row.Attempts))); markErr != nil {
				return posted, markErr
			}
			continue
		}
		if err := p.store.MarkRevenuePosted(ctx, row, booking.InvoiceID, booking.InvoiceNumber); err != nil {
			if errors.Is(err, ErrRevenuePostingNotPending) {
				slog.WarnContext(ctx, "erpbridge: revenue posting already settled before mark",
					"stripe_object_id", row.StripeObjectID, "kind", row.Kind, "invoice_id", booking.InvoiceID)
				continue
			}
			return posted, err
		}
		posted++
	}
	return posted, nil
}

func (p *revenuePoster) event(row RevenuePosting, src RevenueSource) erp.PlatformRevenueEvent {
	description := strings.TrimSpace(src.OfferName)
	if description == "" {
		description = "Linear Learn purchase"
	}
	ev := erp.PlatformRevenueEvent{
		TenantCode:     p.cfg.TenantCode,
		CompanyCode:    p.cfg.CompanyCode,
		Kind:           row.Kind,
		StripeObjectID: row.StripeObjectID,
		ChargeObjectID: row.ChargeObjectID,
		AmountMinor:    row.AmountMinor,
		Currency:       row.Currency,
		OccurredAt:     row.OccurredAt,
		CustomerEmail:  src.Email,
		CustomerName:   src.DisplayName,
		ProfileID:      src.ProfileID,
		Description:    "Linear Learn · " + description,
	}
	if row.Kind == erp.PlatformRevenueRefund {
		ev.Description = "Refund · " + ev.Description
	}
	return ev
}

func (p *revenuePoster) run(ctx context.Context) {
	if p == nil {
		return
	}
	ticker := time.NewTicker(revenuePostInterval)
	defer ticker.Stop()
	for {
		if n, err := p.tick(ctx); err != nil {
			slog.WarnContext(ctx, "erpbridge: platform revenue poster tick failed", "error", err)
		} else if n > 0 {
			slog.InfoContext(ctx, "erpbridge: platform revenue booked", "postings", n)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

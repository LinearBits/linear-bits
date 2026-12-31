package erpbridge

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"log/slog"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// RevenuePostingClaimJob is one leased Core billing movement returned by
// ClaimPlatformRevenuePostings for remote booking in standalone Linear ERP.
type RevenuePostingClaimJob struct {
	ID    string                   `json:"id"`
	Event erp.PlatformRevenueEvent `json:"event"`
}

// RevenuePostingClaimBatch carries one leased batch of Core billing events.
type RevenuePostingClaimBatch struct {
	LeaseToken string                   `json:"lease_token"`
	Jobs       []RevenuePostingClaimJob `json:"jobs"`
}

// RevenuePostingAckResult records the booking outcome for one claimed job.
type RevenuePostingAckResult struct {
	ID      string                      `json:"id"`
	Status  string                      `json:"status"`
	Error   string                      `json:"error,omitempty"`
	Posting *erp.PlatformRevenuePosting `json:"posting,omitempty"`
}

// ListPlatformRevenuePostings lists recent booked revenue postings from billing.erp_revenue_postings.
func (r *Repository) ListPlatformRevenuePostings(ctx context.Context, limit int) ([]erp.PlatformRevenuePosting, error) {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	rows, err := pool.Query(ctx, `
		SELECT COALESCE(erp_tenant_id::text, ''), COALESCE(erp_invoice_id, ''), COALESCE(erp_invoice_number, '')
		  FROM billing.erp_revenue_postings
		 WHERE posted_at IS NOT NULL
		 ORDER BY posted_at DESC, occurred_at DESC
		 LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (erp.PlatformRevenuePosting, error) {
		var p erp.PlatformRevenuePosting
		err := row.Scan(&p.TenantID, &p.InvoiceID, &p.InvoiceNumber)
		return p, err
	})
}

// ClaimPlatformRevenuePostings enqueues recent Stripe charges/refunds into
// billing.erp_revenue_postings, claims a lease-protected batch, and hydrates
// customer contact metadata for standalone ERP booking.
// NOTE: lease_token is generated for transport correlation only; persisting and
// verifying it in billing.erp_revenue_postings is deferred until a schema
// migration adds a lease_token column.
func (r *Repository) ClaimPlatformRevenuePostings(
	ctx context.Context,
	cfg RevenuePosterConfig,
	limit int,
) (RevenuePostingClaimBatch, error) {
	if r == nil {
		return RevenuePostingClaimBatch{}, errors.New("erpbridge: repository required")
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var refundSources map[string]RevenueSource
	if cfg.RefundFeed != nil {
		refunds, err := cfg.RefundFeed.ListSucceededRefundsSince(ctx, cfg.Since)
		if err != nil {
			return RevenuePostingClaimBatch{}, err
		}
		if len(refunds) > 0 {
			if _, err := r.EnqueueRefundPostings(ctx, refunds); err != nil {
				return RevenuePostingClaimBatch{}, err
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
		if _, err := r.EnqueueChargePostings(ctx, cfg.Since); err != nil {
			return RevenuePostingClaimBatch{}, err
		}
	} else if _, err := r.EnqueueRevenuePostings(ctx, cfg.Since); err != nil {
		return RevenuePostingClaimBatch{}, err
	}

	due, err := r.DueRevenuePostings(ctx, limit)
	if err != nil {
		return RevenuePostingClaimBatch{}, err
	}
	due = dedupeRefundPostings(due)
	sessions := make([]string, 0, len(due))
	seen := make(map[string]struct{}, len(due))
	for _, row := range due {
		sess := revenueSessionID(row)
		if _, dup := seen[sess]; dup || sess == "" {
			continue
		}
		seen[sess] = struct{}{}
		sessions = append(sessions, sess)
	}
	var prefetched map[string]RevenueSource
	if len(sessions) > 0 {
		prefetched, err = r.RevenueSourcesBySessions(ctx, sessions)
		if err != nil {
			return RevenuePostingClaimBatch{}, err
		}
	}

	jobs := make([]RevenuePostingClaimJob, 0, len(due))
	for _, row := range due {
		var src RevenueSource
		if prefetched != nil {
			src = prefetched[revenueSessionID(row)]
		}
		if row.Kind == "refund" && src.Email == "" && src.ProfileID == "" && refundSources != nil {
			if rfSrc, ok := refundSources[row.StripeObjectID]; ok {
				src = rfSrc
			}
		}
		desc := src.OfferName
		if row.Kind == "refund" {
			if desc != "" {
				desc = "Refund: " + desc
			} else {
				desc = "Stripe refund"
			}
		}
		jobs = append(jobs, RevenuePostingClaimJob{
			ID: row.Kind + "|" + row.StripeObjectID,
			Event: erp.PlatformRevenueEvent{
				TenantCode:     cfg.TenantCode,
				CompanyCode:    cfg.CompanyCode,
				Kind:           row.Kind,
				StripeObjectID: row.StripeObjectID,
				ChargeObjectID: row.ChargeObjectID,
				AmountMinor:    row.AmountMinor,
				Currency:       row.Currency,
				OccurredAt:     row.OccurredAt,
				CustomerEmail:  src.Email,
				CustomerName:   src.DisplayName,
				ProfileID:      src.ProfileID,
				Description:    desc,
			},
		})
	}
	return RevenuePostingClaimBatch{
		LeaseToken: newRevenueLeaseToken(),
		Jobs:       jobs,
	}, nil
}

// AckPlatformRevenuePostings marks claimed postings as booked or reschedules
// failed rows with exponential backoff.
func (r *Repository) AckPlatformRevenuePostings(ctx context.Context, results []RevenuePostingAckResult) error {
	if r == nil {
		return errors.New("erpbridge: repository required")
	}
	now := time.Now().UTC()
	for _, res := range results {
		kind, objectID, ok := strings.Cut(strings.TrimSpace(res.ID), "|")
		if !ok || kind == "" || objectID == "" {
			continue
		}
		posting := RevenuePosting{Kind: kind, StripeObjectID: objectID}
		if strings.EqualFold(strings.TrimSpace(res.Status), "posted") {
			var invID, invNum string
			if res.Posting != nil {
				invID = strings.TrimSpace(res.Posting.InvoiceID)
				invNum = strings.TrimSpace(res.Posting.InvoiceNumber)
			}
			if err := r.MarkRevenuePosted(ctx, posting, invID, invNum); err != nil {
				if errors.Is(err, ErrRevenuePostingNotPending) {
					slog.WarnContext(ctx, "erpbridge: skipping posted ack for non-pending revenue row",
						"stripe_object_id", posting.StripeObjectID, "kind", posting.Kind, "invoice_id", invID)
					continue
				}
				return err
			}
			continue
		}
		errMsg := strings.TrimSpace(res.Error)
		if errMsg == "" {
			errMsg = "remote erp booking failed"
		}
		updated, err := r.MarkRevenueFailedWithBackoff(ctx, posting, errMsg, now)
		if err != nil {
			return err
		}
		if !updated {
			slog.WarnContext(ctx, "erpbridge: skipping failed ack for non-pending revenue row",
				"stripe_object_id", posting.StripeObjectID, "kind", posting.Kind)
		}
	}
	return nil
}

// dedupeRefundPostings drops synthetic checkout-session refund rows (cs_...
// where StripeObjectID == ChargeObjectID) when an authoritative refund row
// (re_... where StripeObjectID != ChargeObjectID) exists for the same charge
// in the batch, preventing duplicate ERP credit notes.
func dedupeRefundPostings(due []RevenuePosting) []RevenuePosting {
	authoritative := make(map[string]struct{})
	for _, row := range due {
		if row.Kind == "refund" && row.ChargeObjectID != "" && row.StripeObjectID != row.ChargeObjectID {
			authoritative[row.ChargeObjectID] = struct{}{}
		}
	}
	if len(authoritative) == 0 {
		return due
	}
	out := make([]RevenuePosting, 0, len(due))
	for _, row := range due {
		if row.Kind == "refund" && row.StripeObjectID == row.ChargeObjectID {
			if _, hasAuth := authoritative[row.ChargeObjectID]; hasAuth {
				continue
			}
		}
		out = append(out, row)
	}
	return out
}

func newRevenueLeaseToken() string {
	var raw [12]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return hex.EncodeToString([]byte(time.Now().UTC().Format(time.RFC3339Nano)))
	}
	return "rev_" + hex.EncodeToString(raw[:])
}

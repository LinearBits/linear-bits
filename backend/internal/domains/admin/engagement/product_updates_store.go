package engagement

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

var (
	errProductUpdateConflict = errors.New("campaign id already belongs to different content")
	errProductUpdateAudit    = errors.New("product update audit failed")
)

type productUpdateCreateError struct {
	kind error
	err  error
}

func (e productUpdateCreateError) Error() string        { return e.err.Error() }
func (e productUpdateCreateError) Unwrap() error        { return e.err }
func (e productUpdateCreateError) Is(target error) bool { return target == e.kind }

func (h *Handler) filterEligibleRecipients(ctx context.Context, prefs []ProductUpdatePref) ([]productRecipient, error) {
	if len(prefs) == 0 {
		return []productRecipient{}, nil
	}
	ids := make([]string, len(prefs))
	for i, p := range prefs {
		ids[i] = p.ProfileID
	}
	eligible, err := h.ports.Profiles.ActiveEmailEligibilityByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	var unverifiedIDs, unverifiedEmails []string
	for _, p := range prefs {
		em, ok := eligible[p.ProfileID]
		if ok && !em.EmailVerified {
			unverifiedIDs = append(unverifiedIDs, p.ProfileID)
			unverifiedEmails = append(unverifiedEmails, em.Email)
		}
	}
	verifiedByAuth, err := h.ports.Auth.VerifiedEmailIdentitiesByPairs(ctx, unverifiedIDs, unverifiedEmails)
	if err != nil {
		return nil, err
	}
	out := make([]productRecipient, 0, len(prefs))
	for _, p := range prefs {
		em, ok := eligible[p.ProfileID]
		if !ok || (!em.EmailVerified && !verifiedByAuth[p.ProfileID]) {
			continue
		}
		out = append(out, productRecipient{
			ID:       p.ProfileID,
			Token:    p.UnsubscribeToken,
			Email:    em.Email,
			Timezone: p.Timezone,
		})
	}
	return out, nil
}

func (h *Handler) countEligibleProductRecipients(ctx context.Context) (int, error) {
	total := 0
	var cursor *string
	for {
		prefs, err := h.ports.Reminders.ListProductUpdatePreferences(ctx, cursor, 1000)
		if err != nil {
			return 0, err
		}
		if len(prefs) == 0 {
			return total, nil
		}
		eligible, err := h.filterEligibleRecipients(ctx, prefs)
		if err != nil {
			return 0, err
		}
		total += len(eligible)
		if len(prefs) < 1000 {
			return total, nil
		}
		last := prefs[len(prefs)-1].ProfileID
		cursor = &last
	}
}

func (h *Handler) productUpdateView(ctx context.Context) (productUpdateView, error) {
	out := productUpdateView{DeliveryAvailable: h.canDeliverProductUpdates(), Campaigns: []productUpdateCampaign{}}
	if err := h.requirePort("reminders", h.ports.Reminders != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("auth", h.ports.Auth != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("outbox", h.ports.Outbox != nil); err != nil {
		return out, err
	}
	eligibleCount, err := h.countEligibleProductRecipients(ctx)
	if err != nil {
		return out, err
	}
	out.EligibleRecipients = eligibleCount

	rows, err := h.db.Pool().Query(ctx, `
select c.id::text,c.subject,c.body,c.status,c.created_at,c.last_error
from platform.admin_product_update_campaigns c order by c.created_at desc limit 20`)
	if err != nil {
		return out, err
	}
	dedupeKeys := []string{}
	for rows.Next() {
		var x productUpdateCampaign
		if err = rows.Scan(&x.ID, &x.Subject, &x.Body, &x.Status, &x.CreatedAt, &x.LastError); err != nil {
			break
		}
		out.Campaigns = append(out.Campaigns, x)
		dedupeKeys = append(dedupeKeys, "product-update:"+x.ID)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, err
	}
	if len(dedupeKeys) > 0 {
		stats, err := h.ports.Outbox.ProductUpdateCampaignStats(ctx, dedupeKeys)
		if err != nil {
			return out, err
		}
		for i := range out.Campaigns {
			if st, ok := stats["product-update:"+out.Campaigns[i].ID]; ok {
				out.Campaigns[i].Recipients = st.Recipients
				out.Campaigns[i].Delivered = st.Delivered
			}
		}
	}
	return out, nil
}

func (h *Handler) createProductUpdateCampaign(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	in productUpdateInput,
) (productUpdateCampaign, error) {
	var stored productUpdateCampaign
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return stored, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	tag, err := tx.Exec(ctx, `
insert into platform.admin_product_update_campaigns (id,subject,body,created_by)
values ($1::uuid,$2,$3,$4::uuid) on conflict (id) do nothing`,
		in.ID, in.Subject, in.Body, actor.ID)
	if err != nil {
		return stored, err
	}
	err = tx.QueryRow(ctx, `
select id::text,subject,body,status,created_at,last_error
from platform.admin_product_update_campaigns where id=$1::uuid`, in.ID).Scan(
		&stored.ID, &stored.Subject, &stored.Body, &stored.Status, &stored.CreatedAt, &stored.LastError)
	if err != nil {
		return stored, err
	}
	if stored.Subject != in.Subject || stored.Body != in.Body {
		return stored, errProductUpdateConflict
	}
	if tag.RowsAffected() == 1 {
		after, _ := json.Marshal(map[string]string{"audience": "verified opted-in learners", "status": "queued"})
		if err := audit.InsertEntry(ctx, tx, actor, r, auditEntry{
			Action: auditCreate, Resource: "product_update_campaign", RecordID: stored.ID,
			Summary: "Queued opted-in product update", After: after,
		}); err != nil {
			return stored, productUpdateCreateError{kind: errProductUpdateAudit, err: err}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return stored, err
	}
	return stored, nil
}

func (h *Handler) claimProductCampaign(ctx context.Context) (productCampaignClaim, error) {
	var c productCampaignClaim
	err := h.db.Pool().QueryRow(ctx, `
with candidate as (
 select id from platform.admin_product_update_campaigns
 where attempts<5 and next_attempt_at<=now()
   and (status='queued' or (status='preparing' and lease_until<now()))
 order by created_at for update skip locked limit 1
)
update platform.admin_product_update_campaigns c
set status='preparing',lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes',
    attempts=c.attempts+1,updated_at=now()
from candidate x where c.id=x.id
returning c.id::text,c.subject,c.body,c.cursor_profile_id::text,c.lease_token::text,c.attempts`).Scan(
		&c.ID, &c.Subject, &c.Body, &c.Cursor, &c.LeaseToken, &c.Attempts)
	return c, err
}

func (h *Handler) claimNextProductCampaign(ctx context.Context) (productCampaignClaim, bool, error) {
	c, err := h.claimProductCampaign(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return c, false, nil
	}
	if err != nil {
		return c, false, err
	}
	return c, true, nil
}

func (h *Handler) listProductRecipients(ctx context.Context, cursor *string) ([]productRecipient, string, bool, error) {
	if err := h.requirePort("reminders", h.ports.Reminders != nil); err != nil {
		return nil, "", false, err
	}
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return nil, "", false, err
	}
	if err := h.requirePort("auth", h.ports.Auth != nil); err != nil {
		return nil, "", false, err
	}
	const pageSize = 200
	prefs, err := h.ports.Reminders.ListProductUpdatePreferences(ctx, cursor, pageSize)
	if err != nil {
		return nil, "", false, err
	}
	if len(prefs) == 0 {
		return nil, "", false, nil
	}
	recipients, err := h.filterEligibleRecipients(ctx, prefs)
	if err != nil {
		return nil, "", false, err
	}
	return recipients, prefs[len(prefs)-1].ProfileID, len(prefs) == pageSize, nil
}

func (h *Handler) enqueueProductCampaignBatch(ctx context.Context, batch []notificationemail.ResolvedEntry) error {
	_, err := notificationemail.EnqueueResolvedBatch(ctx, h.db.Pool(), batch)
	return err
}

func (h *Handler) markProductCampaignPrepared(ctx context.Context, id, leaseToken string) error {
	tag, err := h.db.Pool().Exec(ctx, `
update platform.admin_product_update_campaigns
set status='prepared',lease_token=null,lease_until=null,updated_at=now(),last_error=''
where id=$1::uuid and lease_token=$2::uuid`, id, leaseToken)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("campaign lease lost")
	}
	return nil
}

func (h *Handler) advanceProductCampaignCursor(ctx context.Context, id, leaseToken, cursor string) error {
	tag, err := h.db.Pool().Exec(ctx, `
update platform.admin_product_update_campaigns
set cursor_profile_id=$3::uuid,lease_until=now()+interval '3 minutes',
    attempts=0,updated_at=now()
where id=$1::uuid and lease_token=$2::uuid`, id, leaseToken, cursor)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("campaign lease lost")
	}
	return nil
}

func (h *Handler) requeueProductCampaign(ctx context.Context, id, leaseToken string) error {
	_, err := h.db.Pool().Exec(ctx, `
update platform.admin_product_update_campaigns
set status='queued',lease_token=null,lease_until=null,next_attempt_at=now()+interval '10 seconds',updated_at=now()
where id=$1::uuid and lease_token=$2::uuid`, id, leaseToken)
	return err
}

func (h *Handler) failProductCampaign(ctx context.Context, c productCampaignClaim, sendErr error) {
	status := "queued"
	if c.Attempts >= 5 {
		status = "failed"
	}
	_, err := h.db.Pool().Exec(ctx, `
update platform.admin_product_update_campaigns
set status=$3,lease_token=null,lease_until=null,
    next_attempt_at=now()+interval '2 minutes',last_error=$4,updated_at=now()
where id=$1::uuid and lease_token=$2::uuid`,
		c.ID, c.LeaseToken, status, truncateDigestError(sendErr))
	if err != nil {
		slog.WarnContext(ctx, "product campaign retry update failed", "error", err)
	}
}

package engagement

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/jackc/pgx/v5"
)

type productUpdateCampaign struct {
	ID         string    `json:"id"`
	Subject    string    `json:"subject"`
	Body       string    `json:"body"`
	Status     string    `json:"status"`
	Recipients int       `json:"recipients"`
	Delivered  int       `json:"delivered"`
	CreatedAt  time.Time `json:"createdAt"`
	LastError  string    `json:"lastError,omitempty"`
}

type productUpdateView struct {
	EligibleRecipients int                     `json:"eligibleRecipients"`
	DeliveryAvailable  bool                    `json:"deliveryAvailable"`
	Campaigns          []productUpdateCampaign `json:"campaigns"`
}

type productUpdateInput struct {
	ID      string `json:"id"`
	Subject string `json:"subject"`
	Body    string `json:"body"`
}

func (h *Handler) SetProductUpdateDeliveryReady(ready bool) {
	if h != nil {
		h.productUpdateDeliveryReady = ready
	}
}

func (h *Handler) registerProductUpdateRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/engagement/product-updates", h.handleGetProductUpdates)
	mux.HandleFunc("POST /api/admin/engagement/product-updates", h.handlePostProductUpdates)
	h.registerProductUpdateStarterRoutes(mux)
}

func (h *Handler) productUpdateView(ctx context.Context) (productUpdateView, error) {
	out := productUpdateView{DeliveryAvailable: h.productUpdateDeliveryReady, Campaigns: []productUpdateCampaign{}}
	err := h.db.Pool().QueryRow(ctx, `
select count(*)::int
from public.learning_engagement_email_preferences pref
join public.profiles p on p.id=pref.profile_id
where pref.product_updates and not p.is_anonymous and not p.is_test and p.account_status = 'active'
  and nullif(btrim(p.email),'') is not null
  and (p.email_verified_at is not null or exists (
    select 1 from public.auth_identities i where i.profile_id=p.id
      and i.email_verified and lower(btrim(i.email))=lower(btrim(p.email))
  ))`).Scan(&out.EligibleRecipients)
	if err != nil {
		return out, err
	}
	rows, err := h.db.Pool().Query(ctx, `
select c.id::text,c.subject,c.body,c.status,c.created_at,c.last_error,
  (select count(*)::int from kernel.notification_email_outbox o where o.event='product_updates' and o.dedupe_key='product-update:'||c.id::text),
  (select count(*)::int from kernel.notification_email_outbox o where o.event='product_updates' and o.dedupe_key='product-update:'||c.id::text and o.delivered_at is not null)
from public.admin_product_update_campaigns c order by c.created_at desc limit 20`)
	if err != nil {
		return out, err
	}
	for rows.Next() {
		var x productUpdateCampaign
		if err = rows.Scan(&x.ID, &x.Subject, &x.Body, &x.Status, &x.CreatedAt, &x.LastError, &x.Recipients, &x.Delivered); err != nil {
			break
		}
		out.Campaigns = append(out.Campaigns, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	return out, err
}

func (h *Handler) handleGetProductUpdates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "product updates unavailable")
		return
	}
	out, err := h.productUpdateView(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "product updates unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func validProductUpdate(in productUpdateInput) bool {
	if !pgkit.IsCanonicalUUID(in.ID) {
		return false
	}
	in.Subject = strings.TrimSpace(in.Subject)
	in.Body = strings.TrimSpace(in.Body)
	return len(in.Subject) > 0 && len(in.Subject) <= 240 && !strings.ContainsAny(in.Subject, "\r\n") &&
		len(in.Body) >= 10 && len(in.Body) <= 8000
}

func (h *Handler) handlePostProductUpdates(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	if !sameOriginEngagement(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if h.db == nil || h.db.Pool() == nil || !h.productUpdateDeliveryReady || strings.TrimRight(config.LoadOrigins().APIPublicURL, "/") == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "product update delivery unavailable")
		return
	}
	var in productUpdateInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid product update")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF || !validProductUpdate(in) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid product update")
		return
	}
	in.Subject, in.Body = strings.TrimSpace(in.Subject), strings.TrimSpace(in.Body)
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "product update unavailable")
		return
	}
	defer tx.Rollback(r.Context())
	tag, err := tx.Exec(r.Context(), `
insert into public.admin_product_update_campaigns (id,subject,body,created_by)
values ($1::uuid,$2,$3,$4::uuid) on conflict (id) do nothing`,
		in.ID, in.Subject, in.Body, actor.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "product update unavailable")
		return
	}
	var stored productUpdateCampaign
	err = tx.QueryRow(r.Context(), `
select id::text,subject,body,status,created_at,last_error
from public.admin_product_update_campaigns where id=$1::uuid`, in.ID).Scan(
		&stored.ID, &stored.Subject, &stored.Body, &stored.Status, &stored.CreatedAt, &stored.LastError)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "product update unavailable")
		return
	}
	if stored.Subject != in.Subject || stored.Body != in.Body {
		httputil.WriteErr(w, http.StatusConflict, "campaign id already belongs to different content")
		return
	}
	if tag.RowsAffected() == 1 {
		after, _ := json.Marshal(map[string]string{"audience": "verified opted-in learners", "status": "queued"})
		if err := audit.InsertEntry(r.Context(), tx, actor, r, auditEntry{
			Action: auditCreate, Resource: "product_update_campaign", RecordID: stored.ID,
			Summary: "Queued opted-in product update", After: after,
		}); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "product update audit failed")
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "product update unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusAccepted, stored)
}

type productCampaignClaim struct {
	ID         string
	Subject    string
	Body       string
	Cursor     *string
	LeaseToken string
	Attempts   int
}

func (h *Handler) claimProductCampaign(ctx context.Context) (productCampaignClaim, error) {
	var c productCampaignClaim
	err := h.db.Pool().QueryRow(ctx, `
with candidate as (
 select id from public.admin_product_update_campaigns
 where attempts<5 and next_attempt_at<=now()
   and (status='queued' or (status='preparing' and lease_until<now()))
 order by created_at for update skip locked limit 1
)
update public.admin_product_update_campaigns c
set status='preparing',lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes',
    attempts=c.attempts+1,updated_at=now()
from candidate x where c.id=x.id
returning c.id::text,c.subject,c.body,c.cursor_profile_id::text,c.lease_token::text,c.attempts`).Scan(
		&c.ID, &c.Subject, &c.Body, &c.Cursor, &c.LeaseToken, &c.Attempts)
	return c, err
}

type productRecipient struct{ ID, Token, Email, Timezone string }

func (h *Handler) prepareProductCampaign(ctx context.Context, c productCampaignClaim) error {
	cursor := c.Cursor
	apiBaseURL := strings.TrimRight(config.LoadOrigins().APIPublicURL, "/")
	if apiBaseURL == "" {
		return errors.New("API_PUBLIC_URL must be configured before sending product updates")
	}
	for page := 0; page < 100; page++ {
		rows, err := h.db.Pool().Query(ctx, `
select p.id::text,pref.unsubscribe_token,lower(btrim(p.email)),coalesce(nullif(btrim(pref.timezone),''),'UTC')
from public.learning_engagement_email_preferences pref
join public.profiles p on p.id=pref.profile_id
where pref.product_updates and not p.is_anonymous and not p.is_test and p.account_status = 'active'
  and nullif(btrim(p.email),'') is not null
  and ($1::uuid is null or p.id>$1::uuid)
  and (p.email_verified_at is not null or exists (
    select 1 from public.auth_identities i where i.profile_id=p.id
      and i.email_verified and lower(btrim(i.email))=lower(btrim(p.email))
  ))
order by p.id limit 200`, cursor)
		if err != nil {
			return err
		}
		recipients := make([]productRecipient, 0, 200)
		for rows.Next() {
			var recipient productRecipient
			if err = rows.Scan(&recipient.ID, &recipient.Token, &recipient.Email, &recipient.Timezone); err != nil {
				break
			}
			recipients = append(recipients, recipient)
		}
		if err == nil {
			err = rows.Err()
		}
		rows.Close()
		if err != nil {
			return err
		}
		if len(recipients) > 0 {
			batch := make([]notificationemail.ResolvedEntry, 0, len(recipients))
			for _, recipient := range recipients {
				unsubscribe := apiBaseURL + "/api/learning-email/unsubscribe?token=" + url.QueryEscape(recipient.Token)
				// One unreadable stored timezone would fail the whole page, and with
				// it every later one. An immediate mail does not depend on it.
				timezone := recipient.Timezone
				if _, err := notificationemail.LoadLocation(timezone); err != nil {
					timezone = "UTC"
				}
				body := c.Body + "\n\nStop product updates: " + unsubscribe + "\n"
				batch = append(batch, notificationemail.ResolvedEntry{
					Params: notificationemail.Params{
						ProfileID: recipient.ID, Workspace: notificationemail.WorkspaceCandidate,
						Event:     notificationemail.EventProductUpdates,
						DedupeKey: "product-update:" + c.ID, Subject: c.Subject, Body: body,
						ListUnsubscribeURL: unsubscribe,
					},
					ToAddress: recipient.Email,
					Cadence:   "immediate",
					Timezone:  timezone,
				})
			}
			if _, err = notificationemail.EnqueueResolvedBatch(ctx, h.db.Pool(), batch); err != nil {
				return err
			}
		}
		if len(recipients) == 0 {
			tag, err := h.db.Pool().Exec(ctx, `
update public.admin_product_update_campaigns
set status='prepared',lease_token=null,lease_until=null,updated_at=now(),last_error=''
where id=$1::uuid and lease_token=$2::uuid`, c.ID, c.LeaseToken)
			if err != nil {
				return err
			}
			if tag.RowsAffected() != 1 {
				return fmt.Errorf("campaign lease lost")
			}
			return nil
		}
		last := recipients[len(recipients)-1].ID
		tag, err := h.db.Pool().Exec(ctx, `
update public.admin_product_update_campaigns
set cursor_profile_id=$3::uuid,lease_until=now()+interval '3 minutes',
    attempts=0,updated_at=now()
where id=$1::uuid and lease_token=$2::uuid`, c.ID, c.LeaseToken, last)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return fmt.Errorf("campaign lease lost")
		}
		cursor = &last
		if len(recipients) < 200 {
			tag, err := h.db.Pool().Exec(ctx, `
update public.admin_product_update_campaigns
set status='prepared',lease_token=null,lease_until=null,updated_at=now(),last_error=''
where id=$1::uuid and lease_token=$2::uuid`, c.ID, c.LeaseToken)
			if err != nil {
				return err
			}
			if tag.RowsAffected() != 1 {
				return fmt.Errorf("campaign lease lost")
			}
			return nil
		}
	}
	_, err := h.db.Pool().Exec(ctx, `
update public.admin_product_update_campaigns
set status='queued',lease_token=null,lease_until=null,next_attempt_at=now()+interval '10 seconds',updated_at=now()
where id=$1::uuid and lease_token=$2::uuid`, c.ID, c.LeaseToken)
	return err
}

func (h *Handler) failProductCampaign(ctx context.Context, c productCampaignClaim, sendErr error) {
	status := "queued"
	if c.Attempts >= 5 {
		status = "failed"
	}
	_, err := h.db.Pool().Exec(ctx, `
update public.admin_product_update_campaigns
set status=$3,lease_token=null,lease_until=null,
    next_attempt_at=now()+interval '2 minutes',last_error=$4,updated_at=now()
where id=$1::uuid and lease_token=$2::uuid`,
		c.ID, c.LeaseToken, status, truncateDigestError(sendErr))
	if err != nil {
		slog.Warn("product campaign retry update failed", "error", err)
	}
}

func (h *Handler) RunProductUpdateWorker(ctx context.Context) {
	if h == nil || h.db == nil || h.db.Pool() == nil || !h.productUpdateDeliveryReady {
		return
	}
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for {
		cycleCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
		for i := 0; i < 5; i++ {
			c, err := h.claimProductCampaign(cycleCtx)
			if errors.Is(err, pgx.ErrNoRows) {
				break
			}
			if err != nil {
				slog.Warn("product campaign claim failed", "error", err)
				break
			}
			if err = h.prepareProductCampaign(cycleCtx, c); err != nil {
				slog.Warn("product campaign preparation failed", "error", err)
				h.failProductCampaign(cycleCtx, c, err)
			}
		}
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

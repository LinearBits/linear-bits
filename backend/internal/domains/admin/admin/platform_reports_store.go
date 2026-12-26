package admin

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

const claimPlatformReportDeliveryQuery = `
with due as (
  select d.id from platform.admin_platform_report_deliveries d
  where run_id=$1 and attempts < $2 and next_attempt_at <= now()
    and (status in ('pending', 'failed') or (status='sending' and lease_expires_at <= now()))
    and exists (
      select 1 from platform.admin_platform_report_settings s
      join platform.admin_platform_report_runs r on r.id=d.run_id
      where s.singleton=true and d.recipient=any(s.recipients)
        and (s.updated_by is not null or $6)
        and (r.kind='manual' or (s.enabled and $5))
    )
  order by id for update skip locked limit 1
)
update platform.admin_platform_report_deliveries d
set status='sending', attempts=d.attempts+1, lease_token=$3,
    lease_expires_at=now()+($4 * interval '1 second'), updated_at=now()
from due where d.id=due.id
returning d.id, d.run_id, d.recipient, d.attempts, d.lease_token`

func (h *Handler) claimPlatformReportDelivery(ctx context.Context, runID int64) (*platformReportDelivery, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	var delivery platformReportDelivery
	err = h.db.Pool().QueryRow(ctx, claimPlatformReportDeliveryQuery,
		runID, platformReportMaxAttempts, token, int64(platformReportLease/time.Second),
		PlatformReportAutomaticDeliveryEnabled(), allowLegacyPlatformReportSettings()).Scan(
		&delivery.ID, &delivery.RunID, &delivery.Recipient, &delivery.Attempts, &delivery.LeaseToken,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	return &delivery, err
}

func (h *Handler) markPlatformReportDeliverySent(ctx context.Context, delivery platformReportDelivery, providerID string, now time.Time) error {
	tag, err := h.db.Pool().Exec(ctx, `
update platform.admin_platform_report_deliveries
set status='sent', provider_id=$3, sent_at=$4, last_error='',
    lease_token='', lease_expires_at=null, updated_at=$4
where id=$1 and lease_token=$2 and status='sending'`,
		delivery.ID, delivery.LeaseToken, strings.TrimSpace(providerID), now)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("platform report delivery lease lost")
	}
	return nil
}

func (h *Handler) markPlatformReportDeliveryFailed(ctx context.Context, delivery platformReportDelivery, sendErr error, now time.Time) error {
	message := strings.TrimSpace(sendErr.Error())
	// Rune-safe: a byte cut could split a UTF-8 sequence, Postgres would refuse
	// the text, and the delivery would sit in 'sending' until its lease lapsed.
	message = truncateRunes(message, 2000)
	_, err := h.db.Pool().Exec(ctx, `
update platform.admin_platform_report_deliveries
set status='failed', last_error=$3, next_attempt_at=$4,
    lease_token='', lease_expires_at=null, updated_at=$5
where id=$1 and lease_token=$2 and status='sending'`, delivery.ID, delivery.LeaseToken,
		message, now.Add(platformReportRetryDelay(delivery.Attempts)), now)
	return err
}

func (h *Handler) finalizePlatformReportRun(ctx context.Context, runID int64) (string, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	locked, err := tx.Query(ctx, `
select id from platform.admin_platform_report_deliveries where run_id=$1 for update`, runID)
	if err != nil {
		return "", err
	}
	for locked.Next() {
		var id int64
		if err := locked.Scan(&id); err != nil {
			locked.Close()
			return "", err
		}
	}
	if err := locked.Err(); err != nil {
		locked.Close()
		return "", err
	}
	locked.Close()
	var currentStatus string
	if err := tx.QueryRow(ctx, `
select status from platform.admin_platform_report_runs where id=$1 for update`, runID).Scan(&currentStatus); err != nil {
		return "", err
	}
	if currentStatus == "sent" || currentStatus == "partial" || currentStatus == "failed" {
		if err := tx.Commit(ctx); err != nil {
			return "", err
		}
		return currentStatus, nil
	}
	if _, err := tx.Exec(ctx, `
update platform.admin_platform_report_deliveries
set status='failed', last_error='delivery attempts exhausted after its lease expired',
    lease_token='', lease_expires_at=null, updated_at=now()
where run_id=$1 and status='sending' and attempts >= $2
  and coalesce(lease_expires_at, '-infinity'::timestamptz) <= now()`, runID, platformReportMaxAttempts); err != nil {
		return "", err
	}
	var total, sent, retryable, inFlight, permanent int
	err = tx.QueryRow(ctx, `
select count(*),
       count(*) filter (where status='sent'),
       count(*) filter (where status <> 'sent' and attempts < $2),
       count(*) filter (where status='sending' and lease_expires_at > now()),
       count(*) filter (where status <> 'sent' and attempts >= $2
         and not coalesce(status='sending' and lease_expires_at > now(), false))
from platform.admin_platform_report_deliveries where run_id=$1`, runID, platformReportMaxAttempts).Scan(
		&total, &sent, &retryable, &inFlight, &permanent,
	)
	if err != nil {
		return "", err
	}
	status := "sending"
	lastError := ""
	terminal := false
	switch {
	case total > 0 && sent == total:
		status, terminal = "sent", true
	case inFlight > 0:
		status = "sending"
	case retryable > 0:
		status = "retrying"
		lastError = "one or more report emails are waiting for retry"
	case sent > 0 && permanent > 0:
		status, terminal = "partial", true
		lastError = "one or more report emails could not be delivered"
	case permanent > 0:
		status, terminal = "failed", true
		lastError = "report emails could not be delivered"
	case total == 0:
		status, terminal = "failed", true
		lastError = "report run has no recipients"
	}
	_, err = tx.Exec(ctx, `
update platform.admin_platform_report_runs
set status=$2, delivered_count=$3, last_error=$4,
    completed_at=case when $5 then coalesce(completed_at, now()) else null end
where id=$1`, runID, status, sent, lastError, terminal)
	if err != nil {
		return "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return status, nil
}

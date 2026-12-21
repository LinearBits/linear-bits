package admin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	mailaddress "net/mail"
	"strings"
	"time"
	_ "time/tzdata"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

func defaultPlatformReportConfig() platformReportConfig {
	return platformReportConfig{
		SendTime:   defaultPlatformReportSendTime,
		Timezone:   defaultPlatformReportTimezone,
		Recipients: []string{},
	}
}

// Migration 231 initialized report settings with the reference deployment's
// recipient. Other installations require an owner to save their own settings.
func allowLegacyPlatformReportSettings() bool {
	return strings.TrimRight(config.LoadOrigins().AppURL, "/") == "https://linearbits.com"
}

func effectivePlatformReportConfig(cfg platformReportConfig, savedByOwner bool) platformReportConfig {
	if savedByOwner || allowLegacyPlatformReportSettings() {
		return cfg
	}
	defaults := defaultPlatformReportConfig()
	defaults.UpdatedAt = cfg.UpdatedAt
	return defaults
}

// PlatformReportAutomaticDeliveryEnabled keeps automatic mail out of local,
// preview, and staging databases unless an operator explicitly opts into QA.
func PlatformReportAutomaticDeliveryEnabled() bool {
	_, production := platformReportEnvironment()
	return production || config.Enabled("PLATFORM_DAILY_REPORTS_ALLOW_NONPRODUCTION")
}

func platformReportEnvironment() (string, bool) {
	label, prod := config.PlatformReportEnv()
	if prod {
		return "production", true
	}
	return platformReportEnvironmentLabel(label), false
}

func platformReportEnvironmentLabel(value string) string {
	switch value {
	case "development", "dev":
		return "development"
	case "staging", "stage":
		return "staging"
	case "preview", "test", "testing", "local":
		return value
	default:
		return "non-production"
	}
}

func normalizePlatformReportInput(input platformReportConfigInput) (platformReportConfig, error) {
	return normalizePlatformReportInputWithLimit(input, maxPlatformReportRecipients)
}

func normalizePlatformReportInputWithLimit(input platformReportConfigInput, maxRecipients int) (platformReportConfig, error) {
	if input.Enabled == nil || input.SendTime == nil || input.Timezone == nil || input.Recipients == nil || input.ExpectedUpdatedAt == nil {
		return platformReportConfig{}, fmt.Errorf("enabled, sendTime, timezone, recipients, and expectedUpdatedAt are required")
	}
	cfg := platformReportConfig{
		Enabled: *input.Enabled, SendTime: strings.TrimSpace(*input.SendTime),
		Timezone: strings.TrimSpace(*input.Timezone),
	}
	parsedTime, err := time.Parse("15:04", cfg.SendTime)
	if err != nil || parsedTime.Format("15:04") != cfg.SendTime {
		return platformReportConfig{}, fmt.Errorf("sendTime must use 24-hour HH:MM format")
	}
	if len(cfg.Timezone) > 100 {
		return platformReportConfig{}, fmt.Errorf("timezone is too long")
	}
	if _, err := time.LoadLocation(cfg.Timezone); err != nil {
		return platformReportConfig{}, fmt.Errorf("timezone must be a valid IANA timezone")
	}
	recipients, err := normalizePlatformReportRecipientsWithLimit(*input.Recipients, maxRecipients)
	if err != nil {
		return platformReportConfig{}, err
	}
	if cfg.Enabled && len(recipients) == 0 {
		return platformReportConfig{}, fmt.Errorf("at least one recipient is required when reports are enabled")
	}
	cfg.Recipients = recipients
	return cfg, nil
}

func normalizePlatformReportRecipients(values []string) ([]string, error) {
	return normalizePlatformReportRecipientsWithLimit(values, maxPlatformReportRecipients)
}

func normalizePlatformReportRecipientsWithLimit(values []string, maxRecipients int) ([]string, error) {
	if maxRecipients <= 0 {
		maxRecipients = maxPlatformReportRecipients
	}
	if len(values) > maxRecipients {
		return nil, fmt.Errorf("recipients may contain at most %d addresses", maxRecipients)
	}
	seen := make(map[string]struct{}, len(values))
	out := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" || len(value) > 254 || strings.ContainsAny(value, "\r\n") {
			return nil, fmt.Errorf("each recipient must be a valid email address")
		}
		parsed, err := mailaddress.ParseAddress(value)
		if err != nil || !strings.EqualFold(parsed.Address, value) {
			return nil, fmt.Errorf("each recipient must be a plain email address")
		}
		canonical := strings.ToLower(parsed.Address)
		if _, ok := seen[canonical]; ok {
			continue
		}
		seen[canonical] = struct{}{}
		out = append(out, canonical)
	}
	return out, nil
}

const selectPlatformReportConfigQuery = `
select enabled, to_char(send_time, 'HH24:MI'), timezone, recipients, updated_at, updated_by is not null
from public.admin_platform_report_settings where singleton=true`

func scanPlatformReportConfig(row pgx.Row) (platformReportConfig, error) {
	var cfg platformReportConfig
	var savedByOwner bool
	if err := row.Scan(&cfg.Enabled, &cfg.SendTime, &cfg.Timezone, &cfg.Recipients, &cfg.UpdatedAt, &savedByOwner); err != nil {
		if database.IsNoRows(err) {
			return defaultPlatformReportConfig(), nil
		}
		return platformReportConfig{}, err
	}
	return effectivePlatformReportConfig(cfg, savedByOwner), nil
}

func (h *Handler) loadPlatformReportConfig(ctx context.Context) (platformReportConfig, error) {
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return platformReportConfig{}, fmt.Errorf("platform report store unavailable")
	}
	return scanPlatformReportConfig(h.db.Pool().QueryRow(ctx, selectPlatformReportConfigQuery))
}

// LoadPlatformReportSchedule returns recipients, HH:MM send time, and IANA timezone.
func (h *Handler) LoadPlatformReportSchedule(ctx context.Context) ([]string, string, string, error) {
	cfg, err := h.loadPlatformReportConfig(ctx)
	if err != nil {
		return nil, "", "", err
	}
	return cfg.Recipients, cfg.SendTime, cfg.Timezone, nil
}

// AutomaticPlatformReportDelivery reports whether scheduled delivery is enabled for this env.
func (*Handler) AutomaticPlatformReportDelivery() bool {
	return PlatformReportAutomaticDeliveryEnabled()
}

func (h *Handler) platformReportView(ctx context.Context) (platformReportView, error) {
	return h.platformReportViewForRun(ctx, 0)
}

func (h *Handler) platformReportViewForRun(ctx context.Context, runID int64) (platformReportView, error) {
	cfg, err := h.loadPlatformReportConfig(ctx)
	if err != nil {
		return platformReportView{}, err
	}
	view := platformReportView{platformReportConfig: cfg, LastStatus: "never"}
	view.DeliveryConfigured = h.platformReportMail != nil && h.platformReportMail.Available()
	view.AutomaticDeliveryEnabled = PlatformReportAutomaticDeliveryEnabled()
	if view.AutomaticDeliveryEnabled && view.DeliveryConfigured {
		view.NextScheduledAt = nextPlatformReportScheduledAt(time.Now().UTC(), cfg)
	}
	if runID > 0 {
		view.RunID = &runID
		view.StatusURL = fmt.Sprintf("/api/admin/platform-reports/daily/runs/%d", runID)
	}
	var storedStatus string
	selectedRun := `select id, created_at, started_at, status, delivered_count, recipient_count, last_error from public.admin_platform_report_runs order by created_at desc, id desc limit 1`
	var args []any
	if runID > 0 {
		selectedRun = `select id, created_at, started_at, status, delivered_count, recipient_count, last_error from public.admin_platform_report_runs where id=$1`
		args = append(args, runID)
	}
	err = h.db.Pool().QueryRow(ctx, `
with latest as (`+selectedRun+`)
select
  (select max(sent_at) from public.admin_platform_report_deliveries where status='sent'),
  greatest(
    latest.created_at,
    coalesce(latest.started_at, latest.created_at),
    coalesce((select max(d.updated_at) from public.admin_platform_report_deliveries d where d.run_id=latest.id), latest.created_at)
  ),
  latest.status,
  latest.delivered_count,
  case
    when latest.status='failed' and not exists (
      select 1 from public.admin_platform_report_deliveries d where d.run_id=latest.id
    ) then greatest(latest.recipient_count-latest.delivered_count, 0)
    else (select count(*) from public.admin_platform_report_deliveries d
          where d.run_id=latest.id and d.status='failed')
  end,
  nullif(latest.last_error, '')
from latest`, args...).Scan(
		&view.LastSentAt, &view.LastAttemptAt, &storedStatus,
		&view.LastDeliveredCount, &view.LastFailedCount, &view.LastError,
	)
	if database.IsNoRows(err) {
		if runID > 0 {
			return platformReportView{}, errPlatformReportRunNotFound
		}
		return view, nil
	}
	if err != nil {
		return platformReportView{}, err
	}
	switch storedStatus {
	case "queued", "sending", "retrying":
		view.LastStatus = "sending"
	case "sent", "partial", "failed":
		view.LastStatus = storedStatus
	default:
		view.LastStatus = "failed"
	}
	return view, nil
}

func nextPlatformReportScheduledAt(now time.Time, cfg platformReportConfig) *time.Time {
	if !cfg.Enabled || len(cfg.Recipients) == 0 {
		return nil
	}
	location, err := time.LoadLocation(cfg.Timezone)
	if err != nil {
		return nil
	}
	clock, err := time.Parse("15:04", cfg.SendTime)
	if err != nil {
		return nil
	}
	local := now.In(location)
	next := time.Date(local.Year(), local.Month(), local.Day(), clock.Hour(), clock.Minute(), 0, 0, location)
	if !next.After(local) {
		next = next.AddDate(0, 0, 1)
	}
	utc := next.UTC()
	return &utc
}

const cancelPlatformReportDeliveriesQuery = `
with removed as (
  update public.admin_platform_report_deliveries d
  set status='failed', attempts=$2,
      last_error='report disabled or recipient removed from configuration',
      lease_token='', lease_expires_at=null, updated_at=now()
  from public.admin_platform_report_runs r
  where (
      d.status in ('pending', 'failed')
      or (d.status='sending' and coalesce(d.lease_expires_at, '-infinity'::timestamptz) <= now())
    )
    and d.run_id=r.id
    and (not (d.recipient=any($1::text[])) or (not $3 and r.kind='scheduled'))
  returning d.run_id
), affected as (
  select distinct run_id from removed
), delivery_counts as (
  select d.run_id,
         count(*) filter (where d.status='sent') as sent,
         count(*) filter (where d.status <> 'sent' and d.attempts < $2) as retryable,
         count(*) filter (where d.status='sending' and d.lease_expires_at > now()) as in_flight,
         count(*) filter (where d.status <> 'sent' and d.attempts >= $2
           and not coalesce(d.status='sending' and d.lease_expires_at > now(), false)) as permanent
  from public.admin_platform_report_deliveries d
  join affected a on a.run_id=d.run_id
  group by d.run_id
)
update public.admin_platform_report_runs r
set delivered_count=c.sent,
    status=case
      when r.status in ('sent', 'partial', 'failed') then r.status
      when c.in_flight > 0 then 'sending'
      when c.retryable > 0 then 'retrying'
      when c.sent > 0 and c.permanent > 0 then 'partial'
      else 'failed'
    end,
    last_error='report disabled or one or more recipients were removed',
    completed_at=case
      when r.status in ('sent', 'partial', 'failed') then r.completed_at
      when c.retryable=0 and c.in_flight=0 then coalesce(r.completed_at, now())
      else null
    end
from delivery_counts c where r.id=c.run_id`

func (h *Handler) savePlatformReportConfig(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	cfg platformReportConfig,
	expectedUpdatedAt time.Time,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-platform-daily-report', 0))`); err != nil {
		return err
	}
	defaults := defaultPlatformReportConfig()
	seeded, err := tx.Exec(ctx, `
insert into public.admin_platform_report_settings
  (singleton, enabled, send_time, timezone, recipients)
values (true, $1, $2::time, $3, $4)
on conflict (singleton) do nothing`, defaults.Enabled, defaults.SendTime, defaults.Timezone, defaults.Recipients)
	if err != nil {
		return err
	}
	before, err := scanPlatformReportConfig(tx.QueryRow(ctx, selectPlatformReportConfigQuery+" for update"))
	if err != nil {
		return err
	}
	if !platformReportSaveIsCurrent(seeded.RowsAffected() > 0, before.UpdatedAt, expectedUpdatedAt) {
		return errPlatformReportConflict
	}
	actorID := ""
	if actor != nil {
		actorID = actor.ID
	}
	if _, err := tx.Exec(ctx, `
update public.admin_platform_report_settings
set enabled=$1, send_time=$2::time, timezone=$3, recipients=$4,
    updated_at=now(), updated_by=nullif($5, '')::uuid
where singleton=true`, cfg.Enabled, cfg.SendTime, cfg.Timezone, cfg.Recipients, actorID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, cancelPlatformReportDeliveriesQuery,
		cfg.Recipients, platformReportMaxAttempts, cfg.Enabled); err != nil {
		return err
	}
	beforeJSON, _ := json.Marshal(platformReportAuditConfig(before))
	afterJSON, _ := json.Marshal(platformReportAuditConfig(cfg))
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditConfig, Resource: "platform_daily_report", RecordID: "daily",
		Summary: "Updated daily platform report configuration",
		Before:  beforeJSON, After: afterJSON,
	}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// platformReportSaveIsCurrent is the optimistic-concurrency check for a save.
//
// With no stored row, GET answers the built-in defaults with a zero updatedAt,
// and that zero is what the console sends back. The insert above has just
// stamped the row with now(), so comparing timestamps alone refused every save
// as a conflict — and a reload served the same zero again, forever. A save
// that seeded the row itself and quoted the zero version is current.
func platformReportSaveIsCurrent(seededNow bool, stored, expected time.Time) bool {
	if seededNow {
		return expected.IsZero()
	}
	return stored.Equal(expected)
}

func platformReportAuditConfig(cfg platformReportConfig) map[string]any {
	return map[string]any{
		"enabled": cfg.Enabled, "sendTime": cfg.SendTime,
		"timezone": cfg.Timezone, "recipientCount": len(cfg.Recipients),
	}
}

func platformReportPeriod(now time.Time, cfg platformReportConfig) (time.Time, time.Time, time.Time, error) {
	location, err := time.LoadLocation(cfg.Timezone)
	if err != nil {
		return time.Time{}, time.Time{}, time.Time{}, err
	}
	clock, err := time.Parse("15:04", cfg.SendTime)
	if err != nil {
		return time.Time{}, time.Time{}, time.Time{}, err
	}
	local := now.In(location)
	periodEndLocal := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, location)
	periodStartLocal := periodEndLocal.AddDate(0, 0, -1)
	dueLocal := time.Date(local.Year(), local.Month(), local.Day(), clock.Hour(), clock.Minute(), 0, 0, location)
	return periodStartLocal.UTC(), periodEndLocal.UTC(), dueLocal.UTC(), nil
}

func manualPlatformReportRequestKey(r *http.Request, actor *identitykit.Profile, cfg platformReportConfig, now time.Time) (string, error) {
	provided := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if provided != "" {
		if len(provided) > 128 || strings.ContainsAny(provided, "\r\n") {
			return "", fmt.Errorf("idempotency key must be at most 128 characters")
		}
		sum := sha256.Sum256([]byte(provided))
		return "manual-header-" + hex.EncodeToString(sum[:16]), nil
	}
	actorID := ""
	if actor != nil {
		actorID = actor.ID
	}
	configKey := strings.Join(cfg.Recipients, ",") + "|" + cfg.Timezone + "|" + cfg.SendTime
	minute := now.UTC().Truncate(time.Minute).Format(time.RFC3339)
	sum := sha256.Sum256([]byte(actorID + "|" + minute + "|" + configKey))
	return "manual-window-" + hex.EncodeToString(sum[:16]), nil
}

func (h *Handler) createPlatformReportRun(
	ctx context.Context,
	kind string,
	cfg platformReportConfig,
	actor *identitykit.Profile,
	r *http.Request,
	now time.Time,
	requestKey string,
	mailUnavailable bool,
) (int64, bool, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return 0, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-platform-daily-report', 0))`); err != nil {
		return 0, false, err
	}
	cfg, err = scanPlatformReportConfig(tx.QueryRow(ctx, selectPlatformReportConfigQuery+" for share"))
	if err != nil {
		return 0, false, err
	}
	if len(cfg.Recipients) == 0 {
		return 0, false, fmt.Errorf("at least one report recipient is required")
	}
	if kind == "manual" {
		requestKey, err = manualPlatformReportRequestKey(r, actor, cfg, now)
		if err != nil {
			return 0, false, err
		}
	}
	periodStart, periodEnd, _, err := platformReportPeriod(now, cfg)
	if err != nil {
		return 0, false, err
	}
	actorID := ""
	if actor != nil {
		actorID = actor.ID
	}
	initialStatus := "queued"
	lastError := ""
	var completedAt any
	if mailUnavailable {
		initialStatus = "failed"
		lastError = "durable idempotent email delivery is unavailable"
		completedAt = now
	}
	var id int64
	err = tx.QueryRow(ctx, `
insert into public.admin_platform_report_runs
  (kind, report_period_start, report_period_end, report_timezone, status, request_key,
   requested_by, recipient_count, last_error, completed_at)
values ($1, $2, $3, $4, $5, $6, nullif($7, '')::uuid, $8, $9, $10)
on conflict (request_key) where request_key is not null do nothing
returning id`, kind, periodStart, periodEnd, cfg.Timezone, initialStatus, requestKey,
		actorID, len(cfg.Recipients), lastError, completedAt).Scan(&id)
	existing := false
	if database.IsNoRows(err) {
		existing = true
		err = tx.QueryRow(ctx, `select id from public.admin_platform_report_runs where request_key=$1`, requestKey).Scan(&id)
	}
	if err != nil {
		return 0, false, err
	}
	if !existing && !mailUnavailable {
		if err := queueReportDeliveries(ctx, tx, id, cfg.Recipients, now); err != nil {
			return 0, false, err
		}
	}
	if !existing {
		after, _ := json.Marshal(map[string]any{
			"runId": id, "status": initialStatus, "recipientCount": len(cfg.Recipients),
		})
		if err := insertAudit(ctx, tx, actor, r, auditEntry{
			Action: "manual_send", Resource: "platform_daily_report", RecordID: fmt.Sprint(id),
			Summary: "Requested manual daily platform report delivery", After: after,
		}); err != nil {
			return 0, false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, false, err
	}
	return id, existing, nil
}

// ensureScheduledPlatformReport creates today's scheduled run once it is due.
// The settings row is read under the advisory lock, so a concurrent settings
// change cannot schedule against a stale configuration.
func (h *Handler) ensureScheduledPlatformReport(ctx context.Context, now time.Time) (int64, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-platform-daily-report', 0))`); err != nil {
		return 0, err
	}
	cfg, err := scanPlatformReportConfig(tx.QueryRow(ctx, selectPlatformReportConfigQuery+" for share"))
	if err != nil {
		return 0, err
	}
	periodStart, periodEnd, dueAt, err := platformReportPeriod(now, cfg)
	if err != nil || now.Before(dueAt) || !cfg.Enabled || len(cfg.Recipients) == 0 {
		return 0, err
	}
	location, _ := time.LoadLocation(cfg.Timezone)
	scheduledDate := now.In(location).Format("2006-01-02")
	var id int64
	existing := false
	err = tx.QueryRow(ctx, `
insert into public.admin_platform_report_runs
  (kind, scheduled_date, report_period_start, report_period_end, report_timezone, recipient_count)
values ('scheduled', $1::date, $2, $3, $4, $5)
on conflict (scheduled_date) where kind='scheduled' do nothing
returning id`, scheduledDate, periodStart, periodEnd, cfg.Timezone, len(cfg.Recipients)).Scan(&id)
	if database.IsNoRows(err) {
		existing = true
		err = tx.QueryRow(ctx, `
select id from public.admin_platform_report_runs
where kind='scheduled' and scheduled_date=$1::date`, scheduledDate).Scan(&id)
	}
	if err != nil {
		return 0, err
	}
	if !existing {
		if err := queueReportDeliveries(ctx, tx, id, cfg.Recipients, now); err != nil {
			return 0, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return id, nil
}

// queueReportDeliveries inserts one pending delivery per recipient in a single round trip.
func queueReportDeliveries(ctx context.Context, tx pgx.Tx, runID int64, recipients []string, now time.Time) error {
	batch := &pgx.Batch{}
	for _, recipient := range recipients {
		batch.Queue(`
insert into public.admin_platform_report_deliveries (run_id, recipient, next_attempt_at)
values ($1, $2, $3) on conflict (run_id, recipient) do nothing`, runID, recipient, now)
	}
	return tx.SendBatch(ctx, batch).Close()
}

func (h *Handler) loadOrCollectPlatformReportSnapshot(ctx context.Context, runID int64) (platformReportSnapshot, error) {
	var run platformReportRun
	if err := h.db.Pool().QueryRow(ctx, `
select id, report_period_start, report_period_end, report_timezone, coalesce(metrics::text, '')
from public.admin_platform_report_runs where id=$1`, runID).Scan(
		&run.ID, &run.PeriodStart, &run.PeriodEnd, &run.Timezone, &run.Metrics,
	); err != nil {
		return platformReportSnapshot{}, err
	}
	if len(run.Metrics) > 0 {
		var snapshot platformReportSnapshot
		if err := json.Unmarshal(run.Metrics, &snapshot); err == nil {
			return snapshot, nil
		}
	}
	snapshot := h.collectPlatformReportSnapshot(ctx, run.PeriodStart, run.PeriodEnd, run.Timezone)
	raw, err := json.Marshal(snapshot)
	if err != nil {
		return platformReportSnapshot{}, err
	}
	var persisted []byte
	if err := h.db.Pool().QueryRow(ctx, `
update public.admin_platform_report_runs
set metrics=coalesce(metrics, $2::jsonb), started_at=coalesce(started_at, now()),
    status=case when status in ('sent', 'partial', 'failed') then status else 'sending' end
where id=$1
returning metrics::text`, runID, raw).Scan(&persisted); err != nil {
		return platformReportSnapshot{}, err
	}
	if err := json.Unmarshal(persisted, &snapshot); err != nil {
		return platformReportSnapshot{}, fmt.Errorf("decode persisted platform report snapshot: %w", err)
	}
	return snapshot, nil
}

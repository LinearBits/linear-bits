package admin

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errAnalyticsIntegrationNotFound = errors.New("analytics integration not found")
	errAnalyticsAlertRuleNotFound   = errors.New("analytics alert rule not found")
	errAnalyticsAuditFailed         = errors.New("analytics audit failed")
)

func (h *Handler) listAnalyticsIntegrations(ctx context.Context) ([]analyticsIntegrationConfig, bool, error) {
	out := []analyticsIntegrationConfig{}
	rows, err := h.db.Pool().Query(ctx, `
select provider, display_name, enabled, public_identifier, sample_rate::float8,
       consent_required, debug_mode, notes,
       to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
from platform.analytics_integration_configs
order by provider`)
	if err != nil {
		if isMissingRelationError(err) {
			return out, true, nil
		}
		return nil, false, err
	}
	defer rows.Close()
	for rows.Next() {
		var row analyticsIntegrationConfig
		if err := rows.Scan(&row.Provider, &row.DisplayName, &row.Enabled, &row.PublicIdentifier,
			&row.SampleRate, &row.ConsentRequired, &row.DebugMode, &row.Notes, &row.UpdatedAt); err != nil {
			return nil, false, err
		}
		out = append(out, analyticsIntegrationForDeployment(row))
	}
	return out, false, rows.Err()
}

func (h *Handler) listAnalyticsAlertRules(ctx context.Context) ([]analyticsAlertRule, bool, error) {
	out := []analyticsAlertRule{}
	ruleRows, err := h.db.Pool().Query(ctx, `
select id::text, rule_key, title, metric_key, comparator, threshold::float8,
       window_hours, enabled, severity
from platform.analytics_alert_rules
order by created_at desc, rule_key
limit $1`, maxAnalyticsAlertRules)
	if err != nil {
		if isMissingRelationError(err) {
			return out, true, nil
		}
		return nil, false, err
	}
	defer ruleRows.Close()
	for ruleRows.Next() {
		var rule analyticsAlertRule
		if err := ruleRows.Scan(&rule.ID, &rule.RuleKey, &rule.Title, &rule.MetricKey,
			&rule.Comparator, &rule.Threshold, &rule.WindowHours, &rule.Enabled, &rule.Severity); err != nil {
			return nil, false, err
		}
		out = append(out, rule)
	}
	if err := ruleRows.Err(); err != nil {
		return nil, false, err
	}
	return out, false, nil
}

func (h *Handler) loadAnalyticsTelemetrySummary(ctx context.Context) (analyticsTelemetrySummary, error) {
	var summary analyticsTelemetrySummary
	err := h.db.Pool().QueryRow(ctx, `
select
  count(*)::int,
  count(*) filter (where outcome = 'failure')::int,
  count(*) filter (where outcome = 'denied')::int
from platform.analytics_telemetry_logs
where created_at >= now() - interval '24 hours'`).Scan(&summary.TotalLogs24h, &summary.FailureLogs24h, &summary.DeniedLogs24h)
	if err != nil && isMissingRelationError(err) {
		return summary, nil
	}
	return summary, err
}

func (h *Handler) listAnalyticsTelemetryLogs(
	ctx context.Context,
	qCategory, qOutcome, qPattern string,
	limit int,
) ([]analyticsTelemetryLogRow, error) {
	out := []analyticsTelemetryLogRow{}
	logRows, err := h.db.Pool().Query(ctx, `
select id, category, event_name, outcome, plan_id, feature_key, meter_key, metadata,
       to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
from platform.analytics_telemetry_logs
where ($1 = '' or category = $1)
  and ($2 = '' or outcome = $2)
  and ($3 = '' or event_name ilike $3 escape '\'
       or feature_key ilike $3 escape '\'
       or meter_key ilike $3 escape '\'
       or plan_id ilike $3 escape '\')
order by created_at desc, id desc
limit $4`, qCategory, qOutcome, qPattern, limit)
	if err != nil {
		if isMissingRelationError(err) {
			return out, nil
		}
		return nil, err
	}
	defer logRows.Close()
	for logRows.Next() {
		var row analyticsTelemetryLogRow
		if err := logRows.Scan(&row.ID, &row.Category, &row.EventName, &row.Outcome,
			&row.PlanID, &row.FeatureKey, &row.MeterKey, &row.Metadata, &row.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, logRows.Err()
}

func (h *Handler) updateAnalyticsIntegrationTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	provider string,
	in updateAnalyticsIntegrationInput,
) (analyticsIntegrationConfig, json.RawMessage, error) {
	var updated analyticsIntegrationConfig
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return updated, nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	err = tx.QueryRow(ctx, `
update platform.analytics_integration_configs
set enabled = $2,
    public_identifier = $3,
    sample_rate = $4,
    consent_required = $5,
    debug_mode = $6,
    notes = $7,
    updated_at = now(),
    updated_by = $8::uuid
where provider = $1
returning provider, display_name, enabled, public_identifier, sample_rate::float8,
          consent_required, debug_mode, notes,
          to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
		provider, in.Enabled, in.PublicIdentifier, in.SampleRate, in.ConsentRequired, in.DebugMode, in.Notes, actor.ID,
	).Scan(&updated.Provider, &updated.DisplayName, &updated.Enabled, &updated.PublicIdentifier,
		&updated.SampleRate, &updated.ConsentRequired, &updated.DebugMode, &updated.Notes, &updated.UpdatedAt)
	if database.IsNoRows(err) {
		return updated, nil, errAnalyticsIntegrationNotFound
	}
	if err != nil {
		return updated, nil, err
	}
	afterJSON, _ := json.Marshal(updated)
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action:   auditConfig,
		Resource: "analytics_integrations",
		RecordID: provider,
		Summary:  "updated analytics integration " + provider,
		After:    afterJSON,
	}); err != nil {
		return updated, nil, errors.Join(errAnalyticsAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return updated, nil, err
	}
	return updated, afterJSON, nil
}

func (h *Handler) upsertAnalyticsAlertRuleTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	in createAlertRuleInput,
) (analyticsAlertRule, error) {
	var rule analyticsAlertRule
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return rule, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	err = tx.QueryRow(ctx, `
insert into platform.analytics_alert_rules (
  rule_key, title, metric_key, comparator, threshold, window_hours, enabled, severity
) values ($1, $2, $3, $4, $5, $6, $7, $8)
on conflict (rule_key) do update set
  title = excluded.title,
  metric_key = excluded.metric_key,
  comparator = excluded.comparator,
  threshold = excluded.threshold,
  window_hours = excluded.window_hours,
  enabled = excluded.enabled,
  severity = excluded.severity,
  updated_at = now()
returning id::text, rule_key, title, metric_key, comparator, threshold::float8, window_hours, enabled, severity`,
		in.RuleKey, in.Title, in.MetricKey, in.Comparator, in.Threshold, in.WindowHours, in.Enabled, in.Severity,
	).Scan(&rule.ID, &rule.RuleKey, &rule.Title, &rule.MetricKey, &rule.Comparator, &rule.Threshold, &rule.WindowHours, &rule.Enabled, &rule.Severity)
	if err != nil {
		return rule, err
	}
	afterJSON, _ := json.Marshal(rule)
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action:   auditCreate,
		Resource: "analytics_alert_rules",
		RecordID: rule.ID,
		Summary:  "saved telemetry alert rule " + rule.RuleKey,
		After:    afterJSON,
	}); err != nil {
		return rule, errors.Join(errAnalyticsAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return rule, err
	}
	return rule, nil
}

func (h *Handler) deleteAnalyticsAlertRuleTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	tag, err := tx.Exec(ctx, `delete from platform.analytics_alert_rules where id = $1::uuid`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errAnalyticsAlertRuleNotFound
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action:   auditDelete,
		Resource: "analytics_alert_rules",
		RecordID: id,
		Summary:  "deleted telemetry alert rule " + id,
	}); err != nil {
		return errors.Join(errAnalyticsAuditFailed, err)
	}
	return tx.Commit(ctx)
}

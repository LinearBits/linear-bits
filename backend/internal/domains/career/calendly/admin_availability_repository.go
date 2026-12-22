package calendly

import (
	"context"
	"encoding/json"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) GetAdminAvailability(ctx context.Context, ownerID string) (*Availability, error) {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, errAdminNotFound
	}
	var exists bool
	if err := r.db.Pool().QueryRow(ctx, "select exists(select 1 from public.profiles where id=$1)", ownerUUID).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, errAdminNotFound
	}
	return r.GetAvailability(ctx, ownerID)
}

func (r *Repository) AdminReplaceRules(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, ownerID string, rules []RuleInput, expected *[]RuleInput, reason string) (*Availability, error) {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, errAdminNotFound
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	// Lock on the canonical uuid text: the owner path keys on the
	// database-formatted id, and a client-supplied uppercase or unhyphenated
	// form would hash to a different lock and not serialize with it.
	if _, err := tx.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended($1::uuid::text, 0))", ownerID); err != nil {
		return nil, err
	}
	var ownerExists bool
	if err := tx.QueryRow(ctx, "select exists(select 1 from public.profiles where id=$1)", ownerUUID).Scan(&ownerExists); err != nil {
		return nil, err
	}
	if !ownerExists {
		return nil, errAdminNotFound
	}
	before, err := availabilityWithTx(ctx, tx, ownerID)
	if err != nil {
		return nil, err
	}
	if expected != nil && !sameRuleSet(before.Rules, *expected) {
		return nil, errAvailabilityChanged
	}
	qtx := r.db.Q.WithTx(tx)
	if err := qtx.DeleteCalendlyRulesForOwner(ctx, ownerUUID); err != nil {
		return nil, err
	}
	if len(rules) > 0 {
		days := make([]int32, len(rules))
		starts := make([]int32, len(rules))
		ends := make([]int32, len(rules))
		for i, rule := range rules {
			days[i] = int32(rule.DayOfWeek)
			starts[i] = int32(rule.StartMinute)
			ends[i] = int32(rule.EndMinute)
		}
		if err := qtx.InsertCalendlyRules(ctx, postgres.InsertCalendlyRulesParams{OwnerID: ownerUUID, Days: days, Starts: starts, Ends: ends}); err != nil {
			return nil, err
		}
	}
	after, err := availabilityWithTx(ctx, tx, ownerID)
	if err != nil {
		return nil, err
	}
	if err := queueAvailabilitySync(ctx, tx, ownerID); err != nil {
		return nil, err
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(after)
	if err := audit.InsertWithMeta(ctx, tx, actor, meta, "update", "scheduling_availability", ownerID, "Replaced weekly availability: "+reason, beforeJSON, afterJSON); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return after, nil
}

func (r *Repository) AdminUpsertOverride(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, ownerID string, override OverrideInput, reason string) (*Availability, error) {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, errAdminNotFound
	}
	onDate, err := dateVal(override.OnDate)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	// Lock on the canonical uuid text: the owner path keys on the
	// database-formatted id, and a client-supplied uppercase or unhyphenated
	// form would hash to a different lock and not serialize with it.
	if _, err := tx.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended($1::uuid::text, 0))", ownerID); err != nil {
		return nil, err
	}
	var ownerExists bool
	if err := tx.QueryRow(ctx, "select exists(select 1 from public.profiles where id=$1)", ownerUUID).Scan(&ownerExists); err != nil {
		return nil, err
	}
	if !ownerExists {
		return nil, errAdminNotFound
	}
	before, err := availabilityWithTx(ctx, tx, ownerID)
	if err != nil {
		return nil, err
	}
	row, err := r.db.Q.WithTx(tx).UpsertCalendlyOverride(ctx, postgres.UpsertCalendlyOverrideParams{
		OwnerID: ownerUUID, OnDate: onDate, Available: override.Available,
		StartMinute: nInt(override.StartMinute), EndMinute: nInt(override.EndMinute),
	})
	if err != nil {
		return nil, err
	}
	after, err := availabilityWithTx(ctx, tx, ownerID)
	if err != nil {
		return nil, err
	}
	if err := queueAvailabilitySync(ctx, tx, ownerID); err != nil {
		return nil, err
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(after)
	if err := audit.InsertWithMeta(ctx, tx, actor, meta, "update", "scheduling_availability_override", row.ID, "Saved date override: "+reason, beforeJSON, afterJSON); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return after, nil
}

func (r *Repository) AdminDeleteOverride(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, ownerID, id, reason string) (*Availability, error) {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, errAdminNotFound
	}
	overrideUUID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, errAdminNotFound
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	// Lock on the canonical uuid text: the owner path keys on the
	// database-formatted id, and a client-supplied uppercase or unhyphenated
	// form would hash to a different lock and not serialize with it.
	if _, err := tx.Exec(ctx, "select pg_advisory_xact_lock(hashtextextended($1::uuid::text, 0))", ownerID); err != nil {
		return nil, err
	}
	before, err := availabilityWithTx(ctx, tx, ownerID)
	if err != nil {
		return nil, err
	}
	count, err := r.db.Q.WithTx(tx).DeleteCalendlyOverride(ctx, postgres.DeleteCalendlyOverrideParams{ID: overrideUUID, OwnerID: ownerUUID})
	if err != nil {
		return nil, err
	}
	if count != 1 {
		return nil, errAdminNotFound
	}
	after, err := availabilityWithTx(ctx, tx, ownerID)
	if err != nil {
		return nil, err
	}
	if err := queueAvailabilitySync(ctx, tx, ownerID); err != nil {
		return nil, err
	}
	beforeJSON, _ := json.Marshal(before)
	afterJSON, _ := json.Marshal(after)
	if err := audit.InsertWithMeta(ctx, tx, actor, meta, "delete", "scheduling_availability_override", id, "Deleted date override: "+reason, beforeJSON, afterJSON); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return after, nil
}

func availabilityWithTx(ctx context.Context, tx pgx.Tx, ownerID string) (*Availability, error) {
	rules := make([]AvailabilityRule, 0)
	rows, err := tx.Query(ctx, "select id::text, day_of_week, start_minute, end_minute from crm_ops.calendly_availability_rules where owner_profile_id=$1::uuid order by day_of_week,start_minute", ownerID)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var rule AvailabilityRule
		if err := rows.Scan(&rule.ID, &rule.DayOfWeek, &rule.StartMinute, &rule.EndMinute); err != nil {
			rows.Close()
			return nil, err
		}
		rules = append(rules, rule)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()
	overrides := make([]Override, 0)
	rows, err = tx.Query(ctx, "select id::text, on_date::text, available, start_minute, end_minute from crm_ops.calendly_availability_overrides where owner_profile_id=$1::uuid order by on_date", ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var ov Override
		var start, end pgtype.Int4
		if err := rows.Scan(&ov.ID, &ov.OnDate, &ov.Available, &start, &end); err != nil {
			return nil, err
		}
		ov.StartMinute, ov.EndMinute = optInt(start), optInt(end)
		overrides = append(overrides, ov)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &Availability{Rules: rules, Overrides: overrides}, nil
}

// sameRuleSet reports whether the stored rules are exactly the expected ones,
// ignoring order and row ids.
func sameRuleSet(stored []AvailabilityRule, expected []RuleInput) bool {
	if len(stored) != len(expected) {
		return false
	}
	counts := make(map[[3]int]int, len(stored))
	for _, rule := range stored {
		counts[[3]int{rule.DayOfWeek, rule.StartMinute, rule.EndMinute}]++
	}
	for _, rule := range expected {
		key := [3]int{rule.DayOfWeek, rule.StartMinute, rule.EndMinute}
		if counts[key] == 0 {
			return false
		}
		counts[key]--
	}
	return true
}

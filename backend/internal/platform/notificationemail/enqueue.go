package notificationemail

import (
	"context"
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type Workspace string

const (
	WorkspaceCandidate Workspace = "candidate"
	WorkspaceEmployer  Workspace = "employer"
)

type DBTX interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

type Params struct {
	ProfileID          string
	OrganizationID     string
	Workspace          Workspace
	Event              string
	DedupeKey          string
	Subject            string
	Body               string
	ListUnsubscribeURL string
	EmployerMessageID  *int64
}

// Preference is whether and when a profile takes email for one event.
type Preference struct {
	Event           string
	Cadence         string
	Enabled         bool
	Timezone        string
	QuietHoursStart string
	QuietHoursEnd   string
}

// Enqueue queues one email. prefs answers for the events a domain keeps its
// own opt-in for; nil leaves every event to platform.notification_preferences.
func Enqueue(ctx context.Context, db DBTX, params Params, prefs PreferenceSource) (bool, error) {
	params, err := normalizeParams(params)
	if err != nil {
		return false, err
	}
	if params.Workspace == WorkspaceEmployer {
		return false, fmt.Errorf("employer notifications belong on the Jobs service")
	}

	recipients := recipientPortFrom(ctx, nil)
	if recipients == nil {
		return false, fmt.Errorf("notificationemail recipient port not configured")
	}
	toAddress, ok, err := recipients.ResolveEmail(ctx, db, params.ProfileID)
	if err != nil {
		return false, fmt.Errorf("resolve notification email recipient: %w", err)
	}
	if !ok {
		return false, nil
	}
	parsed, err := mail.ParseAddress(toAddress)
	if err != nil || !strings.EqualFold(parsed.Address, toAddress) {
		//nolint:nilerr // invalid email address skips enqueue
		return false, nil
	}

	preference, err := resolveDeliveryPreference(ctx, db, params, prefs)
	if err != nil {
		return false, err
	}
	if !preference.Enabled || preference.Cadence == "off" {
		return false, nil
	}
	// A review digest is enqueued by a scheduler that has already picked the
	// learner's local send moment; re-deriving a daily/weekly slot here would
	// push it a whole period into the future.
	scheduleCadence := preference.Cadence
	if params.Event == EventReviewDigest || params.Event == EventProgressSummary {
		scheduleCadence = "immediate"
	}
	scheduledFor, err := ScheduledAt(
		time.Now().UTC(),
		scheduleCadence,
		preference.Timezone,
		preference.QuietHoursStart,
		preference.QuietHoursEnd,
	)
	if err != nil {
		return false, fmt.Errorf("schedule notification email: %w", err)
	}

	var id int64
	err = db.QueryRow(ctx, `
		insert into platform.notification_email_outbox(
		  profile_id, organization_id, workspace, event, dedupe_key,
		  to_address, subject, body_text, list_unsubscribe_url,
		  employer_message_id, cadence,
		  scheduled_for, next_attempt_at
		) values (
		  $1::uuid, nullif($2, '')::uuid, $3, $4, $5,
		  $6, $7, $8, nullif($9, ''), $10, $11, $12, $12
		)
		on conflict do nothing
		returning id`,
		params.ProfileID, params.OrganizationID, string(params.Workspace),
		params.Event, params.DedupeKey, toAddress, params.Subject, params.Body,
		params.ListUnsubscribeURL, params.EmployerMessageID, preference.Cadence, scheduledFor,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("enqueue notification email: %w", err)
	}
	return true, nil
}

// ResolvedEntry holds a pre-resolved recipient ready for bulk outbox enqueueing
// when the caller has already joined profiles and engagement preferences.
type ResolvedEntry struct {
	Params    Params
	ToAddress string
	Cadence   string
	Timezone  string
}

// EnqueueResolvedBatch validates and inserts a batch of already-resolved
// candidate notification rows into platform.notification_email_outbox in one
// SQL round-trip using unnest.
func EnqueueResolvedBatch(ctx context.Context, db DBTX, entries []ResolvedEntry) (int, error) {
	if len(entries) == 0 {
		return 0, nil
	}
	n := len(entries)
	profileIDs := make([]string, 0, n)
	workspaces := make([]string, 0, n)
	events := make([]string, 0, n)
	dedupeKeys := make([]string, 0, n)
	toAddresses := make([]string, 0, n)
	subjects := make([]string, 0, n)
	bodies := make([]string, 0, n)
	unsubURLs := make([]string, 0, n)
	cadences := make([]string, 0, n)
	scheduledFors := make([]time.Time, 0, n)
	now := time.Now().UTC()
	for _, entry := range entries {
		params, err := normalizeParams(entry.Params)
		if err != nil {
			return 0, err
		}
		if params.Workspace == WorkspaceEmployer {
			return 0, fmt.Errorf("employer notifications belong on the Jobs service")
		}
		toAddress := strings.ToLower(strings.TrimSpace(entry.ToAddress))
		if toAddress == "" {
			continue
		}
		parsed, err := mail.ParseAddress(toAddress)
		if err != nil || !strings.EqualFold(parsed.Address, toAddress) {
			continue
		}
		cadence := strings.TrimSpace(entry.Cadence)
		if cadence == "" || cadence == "off" {
			continue
		}
		scheduleCadence := cadence
		if params.Event == EventReviewDigest || params.Event == EventProgressSummary {
			scheduleCadence = "immediate"
		}
		tz := strings.TrimSpace(entry.Timezone)
		if tz == "" {
			tz = "UTC"
		}
		scheduledFor, err := ScheduledAt(now, scheduleCadence, tz, "", "")
		if err != nil {
			return 0, fmt.Errorf("schedule notification email: %w", err)
		}
		profileIDs = append(profileIDs, params.ProfileID)
		workspaces = append(workspaces, string(params.Workspace))
		events = append(events, params.Event)
		dedupeKeys = append(dedupeKeys, params.DedupeKey)
		toAddresses = append(toAddresses, toAddress)
		subjects = append(subjects, params.Subject)
		bodies = append(bodies, params.Body)
		unsubURLs = append(unsubURLs, params.ListUnsubscribeURL)
		cadences = append(cadences, cadence)
		scheduledFors = append(scheduledFors, scheduledFor)
	}
	if len(profileIDs) == 0 {
		return 0, nil
	}
	recipients := recipientPortFrom(ctx, nil)
	if recipients == nil {
		return 0, fmt.Errorf("notificationemail recipient port not configured")
	}
	eligible, err := recipients.FilterEligibleIDs(ctx, db, profileIDs)
	if err != nil {
		return 0, fmt.Errorf("filter notification email recipients: %w", err)
	}
	if len(eligible) == 0 {
		return 0, nil
	}
	w := 0
	for i, id := range profileIDs {
		if !eligible[id] {
			continue
		}
		profileIDs[w] = profileIDs[i]
		workspaces[w] = workspaces[i]
		events[w] = events[i]
		dedupeKeys[w] = dedupeKeys[i]
		toAddresses[w] = toAddresses[i]
		subjects[w] = subjects[i]
		bodies[w] = bodies[i]
		unsubURLs[w] = unsubURLs[i]
		cadences[w] = cadences[i]
		scheduledFors[w] = scheduledFors[i]
		w++
	}
	if w == 0 {
		return 0, nil
	}
	profileIDs = profileIDs[:w]
	workspaces = workspaces[:w]
	events = events[:w]
	dedupeKeys = dedupeKeys[:w]
	toAddresses = toAddresses[:w]
	subjects = subjects[:w]
	bodies = bodies[:w]
	unsubURLs = unsubURLs[:w]
	cadences = cadences[:w]
	scheduledFors = scheduledFors[:w]
	tag, err := db.Exec(ctx, `
		insert into platform.notification_email_outbox(
		  profile_id, organization_id, workspace, event, dedupe_key,
		  to_address, subject, body_text, list_unsubscribe_url,
		  employer_message_id, cadence,
		  scheduled_for, next_attempt_at
		)
		select
		  u.profile_id::uuid, null::uuid, u.workspace, u.event, u.dedupe_key,
		  u.to_address, u.subject, u.body_text, nullif(u.list_unsubscribe_url, ''),
		  null::bigint, u.cadence, u.scheduled_for, u.scheduled_for
		from unnest(
		  $1::text[], $2::text[], $3::text[], $4::text[],
		  $5::text[], $6::text[], $7::text[], $8::text[],
		  $9::text[], $10::timestamptz[]
		) as u(
		  profile_id, workspace, event, dedupe_key,
		  to_address, subject, body_text, list_unsubscribe_url,
		  cadence, scheduled_for
		)
		on conflict do nothing`,
		profileIDs, workspaces, events, dedupeKeys,
		toAddresses, subjects, bodies, unsubURLs,
		cadences, scheduledFors,
	)
	if err != nil {
		return 0, fmt.Errorf("enqueue notification email batch: %w", err)
	}
	return int(tag.RowsAffected()), nil
}

func listEmailPreferences(ctx context.Context, db DBTX, params Params) ([]Preference, error) {
	rows, err := db.Query(ctx, `
		select event, cadence, enabled, coalesce(nullif(timezone, ''), 'UTC'),
		  coalesce(to_char(quiet_hours_start, 'HH24:MI'), ''),
		  coalesce(to_char(quiet_hours_end, 'HH24:MI'), '')
		from platform.notification_preferences
		where profile_id=$1::uuid
		  and organization_id is not distinct from nullif($2, '')::uuid
		  and workspace=$3
		  and channel='email'
		  and event in ($4, '*')
		order by updated_at desc`,
		params.ProfileID, params.OrganizationID, string(params.Workspace), params.Event,
	)
	if err != nil {
		return nil, fmt.Errorf("resolve notification email preference: %w", err)
	}
	defer rows.Close()
	preferences := make([]Preference, 0, 2)
	for rows.Next() {
		var preference Preference
		if err := rows.Scan(
			&preference.Event,
			&preference.Cadence,
			&preference.Enabled,
			&preference.Timezone,
			&preference.QuietHoursStart,
			&preference.QuietHoursEnd,
		); err != nil {
			return nil, err
		}
		preferences = append(preferences, preference)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return preferences, nil
}

func selectEmailPreference(workspace Workspace, event string, preferences []Preference) Preference {
	selected := defaultEmailPreference(workspace, event)
	sawWildcard := false
	for _, preference := range preferences {
		if preference.Event == event {
			return preference
		}
		// preferences arrive ordered updated_at desc, so keep only the newest '*'.
		if preference.Event == "*" && !sawWildcard {
			selected = preference
			sawWildcard = true
		}
	}
	return selected
}

func defaultEmailPreference(workspace Workspace, event string) Preference {
	cadence := "off"
	enabled := false
	switch workspace {
	case WorkspaceCandidate:
		switch event {
		case "reply", "interview", "stage_change":
			cadence, enabled = "immediate", true
		case "job_match":
			cadence, enabled = "daily", true
		}
	case WorkspaceEmployer:
		switch event {
		case "new_application", "candidate_reply", "interview", "stage_change":
			cadence, enabled = "immediate", true
		}
	}
	return Preference{
		Event:    event,
		Cadence:  cadence,
		Enabled:  enabled,
		Timezone: "UTC",
	}
}

// ValidateParams reports whether Enqueue would accept params.
func ValidateParams(params Params) error {
	_, err := normalizeParams(params)
	return err
}

func normalizeParams(params Params) (Params, error) {
	params.ProfileID = strings.TrimSpace(params.ProfileID)
	params.OrganizationID = strings.TrimSpace(params.OrganizationID)
	params.Event = strings.ToLower(strings.TrimSpace(params.Event))
	params.DedupeKey = strings.TrimSpace(params.DedupeKey)
	params.Subject = strings.TrimSpace(params.Subject)
	if params.ProfileID == "" {
		return params, fmt.Errorf("profile id is required")
	}
	switch params.Workspace {
	case WorkspaceCandidate:
		if params.OrganizationID != "" {
			return params, fmt.Errorf("candidate notifications cannot have an organization")
		}
	case WorkspaceEmployer:
		if params.OrganizationID == "" {
			return params, fmt.Errorf("employer notifications require an organization")
		}
	default:
		return params, fmt.Errorf("invalid notification workspace")
	}
	if params.Event == "" || utf8.RuneCountInString(params.Event) > 80 {
		return params, fmt.Errorf("event must contain 1 to 80 characters")
	}
	if params.DedupeKey == "" || utf8.RuneCountInString(params.DedupeKey) > 240 {
		return params, fmt.Errorf("dedupe key must contain 1 to 240 characters")
	}
	if params.Subject == "" || utf8.RuneCountInString(params.Subject) > 240 ||
		strings.ContainsAny(params.Subject, "\r\n") {
		return params, fmt.Errorf("subject must be a single line of 1 to 240 characters")
	}
	if strings.TrimSpace(params.Body) == "" || utf8.RuneCountInString(params.Body) > 100_000 {
		return params, fmt.Errorf("body must contain 1 to 100000 characters")
	}
	params.ListUnsubscribeURL = strings.TrimSpace(params.ListUnsubscribeURL)
	if requiresLearningUnsubscribe(params.Event) && params.ListUnsubscribeURL == "" {
		return params, fmt.Errorf("optional learning email requires a list unsubscribe URL")
	}
	if params.ListUnsubscribeURL != "" {
		if !requiresLearningUnsubscribe(params.Event) {
			return params, fmt.Errorf("list unsubscribe URL is only valid for optional learning emails")
		}
		if err := validateListUnsubscribeURLForEvent(params.ListUnsubscribeURL, params.Event); err != nil {
			return params, err
		}
	}
	if params.EmployerMessageID != nil && *params.EmployerMessageID <= 0 {
		return params, fmt.Errorf("employer message id must be positive")
	}
	return params, nil
}

func requiresLearningUnsubscribe(event string) bool {
	return event == EventReviewDigest || event == EventProgressSummary || event == EventProductUpdates
}

func validateListUnsubscribeURLForEvent(value, event string) error {
	if len(value) > 2048 || strings.ContainsAny(value, "\r\n") {
		return fmt.Errorf("list unsubscribe URL must be a single line of at most 2048 bytes")
	}
	parsed, err := url.ParseRequestURI(value)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" ||
		parsed.User != nil || parsed.Fragment != "" {
		return fmt.Errorf("list unsubscribe URL must be an absolute HTTPS URL")
	}
	query := parsed.Query()
	tokens := query["token"]
	path := ReviewDigestUnsubscribePath
	if event == EventProgressSummary || event == EventProductUpdates {
		path = EngagementUnsubscribePath
	}
	if parsed.Path != path ||
		len(query) != 1 || len(tokens) != 1 || strings.TrimSpace(tokens[0]) == "" {
		return fmt.Errorf("list unsubscribe URL must target the tokenized preference endpoint")
	}
	return nil
}

// QueuedProfiles reports which of profileIDs already have a candidate email
// for event under dedupeKey in the outbox, so a producer skips building them.
func QueuedProfiles(ctx context.Context, db DBTX, event, dedupeKey string, profileIDs []string) (map[string]bool, error) {
	rows, err := db.Query(ctx, `
select distinct profile_id::text
from platform.notification_email_outbox
where profile_id = any($1::uuid[])
  and workspace = $2
  and event = $3
  and dedupe_key = $4`,
		profileIDs, string(WorkspaceCandidate), event, dedupeKey)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	queued := make(map[string]bool)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		queued[id] = true
	}
	return queued, rows.Err()
}

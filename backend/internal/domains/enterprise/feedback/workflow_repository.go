package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// workflowStats adds the migration-302 rollups to Stats: reporter satisfaction,
// the most-reported content, and the busiest tags.
func (r *Repository) workflowStats(ctx context.Context, out *Stats) error {
	out.TopTargets = []TargetCount{}
	out.TopTags = []TagCount{}

	var avg *float64
	if err := r.db.Pool().QueryRow(ctx, `
select count(*), avg(csat)::float8, count(*) filter (where csat >= 4)
from platform.feedback_tickets
where csat is not null and csat_at > now() - interval '90 days'`,
	).Scan(&out.CSAT.Count, &avg, &out.CSAT.Positive); err != nil {
		return err
	}
	out.CSAT.Average = avg

	// The label is whatever the newest report called the thing: content gets
	// renamed, and the latest name is the one triage will recognise.
	rows, err := r.db.Pool().Query(ctx, `
select target_type, target_id,
       (array_agg(target_label order by created_at desc))[1],
       count(*) filter (where status in ('new', 'triaged', 'planned', 'in_progress')),
       count(*)
from platform.feedback_tickets
where target_type <> ''
group by target_type, target_id
order by 4 desc, 5 desc
limit 8`)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var t TargetCount
		if err := rows.Scan(&t.Type, &t.ID, &t.Label, &t.Open, &t.Total); err != nil {
			return err
		}
		out.TopTargets = append(out.TopTargets, t)
	}
	if err := rows.Err(); err != nil {
		return err
	}

	tags, err := r.TagCounts(ctx, 10)
	if err != nil {
		return err
	}
	out.TopTags = tags
	return nil
}

// TagCounts lists every tag in use, busiest first, with its open-report count.
// It is the tag picker's vocabulary as well as the pulse's ranking.
func (r *Repository) TagCounts(ctx context.Context, limit int) ([]TagCount, error) {
	if limit <= 0 || limit > 200 {
		limit = 200
	}
	rows, err := r.db.Pool().Query(ctx, `
select t.tag, count(*) filter (where f.status in ('new', 'triaged', 'planned', 'in_progress'))
from platform.feedback_tickets f, unnest(f.tags) as t(tag)
group by t.tag
order by 2 desc, t.tag
limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TagCount{}
	for rows.Next() {
		var t TagCount
		if err := rows.Scan(&t.Tag, &t.Count); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// maxExportRows bounds a CSV export. An inbox bigger than this wants a date
// filter, not a bigger spreadsheet.
const maxExportRows = 5000

// Export returns every row matching filter, newest first, up to maxExportRows.
func (r *Repository) Export(ctx context.Context, filter ListFilter) ([]Item, error) {
	var matchedProfiles []string
	if filter.Search != "" && r.profiles != nil {
		var err error
		matchedProfiles, err = r.profiles.SearchProfileIDs(ctx, likeEscaper.Replace(filter.Search))
		if err != nil {
			return nil, err
		}
	}
	whereSQL, args := buildWhere(filter, matchedProfiles)
	args = append(args, maxExportRows)
	rows, err := r.db.Pool().Query(ctx, fmt.Sprintf(`
select`+selectColumns+fromClause+`
where %s
order by f.created_at desc, f.id desc
limit $%d`, whereSQL, len(args)), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items, err := collect(rows, 256)
	if err != nil {
		return nil, err
	}
	if err := r.hydrateReporters(ctx, items); err != nil {
		return nil, err
	}
	return items, nil
}

// Duplicates returns the reports merged into parentID.
func (r *Repository) Duplicates(ctx context.Context, parentID string) ([]Item, error) {
	uid, err := database.ParseUUID(parentID)
	if err != nil {
		return []Item{}, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select`+selectColumns+fromClause+`
where f.duplicate_of = $1
order by f.created_at desc
limit 200`, database.PgUUIDString(uid))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items, err := collect(rows, 8)
	if err != nil {
		return nil, err
	}
	if err := r.hydrateReporters(ctx, items); err != nil {
		return nil, err
	}
	return items, nil
}

func mergeTargetMatch(into string) (string, any) {
	into = strings.TrimSpace(into)
	if id, err := database.ParseUUID(into); err == nil {
		return "id = $1", database.PgUUIDString(id)
	}
	return "reference = upper($1)", into
}

var errMergeTarget = errors.New("merge target not found")

func (r *Repository) Merge(
	ctx context.Context,
	childID, into string,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
) (*Item, error) {
	child, err := database.ParseUUID(childID)
	if err != nil {
		return nil, nil
	}
	childStr := database.PgUUIDString(child)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var before []byte
	if err := tx.QueryRow(ctx,
		`select to_jsonb(f) from platform.feedback_tickets f where id = $1 for update`, childStr,
	).Scan(&before); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}

	match, arg := mergeTargetMatch(into)
	var parentID, parentRef string
	var parentDup *string
	if err := tx.QueryRow(ctx, `
select id::text, coalesce(reference, ''), duplicate_of::text
from platform.feedback_tickets
where `+match+`
for update`, arg).Scan(&parentID, &parentRef, &parentDup); err != nil {
		if database.IsNoRows(err) {
			return nil, errMergeTarget
		}
		return nil, err
	}
	if parentDup != nil && *parentDup != "" {
		var rootID, rootRef string
		if err := tx.QueryRow(ctx,
			`select id::text, coalesce(reference, '') from platform.feedback_tickets where id = $1 for update`, *parentDup,
		).Scan(&rootID, &rootRef); err != nil {
			if !database.IsNoRows(err) {
				return nil, err
			}
			// Parent was deleted; treat the matched target ticket as the root.
		} else {
			parentID, parentRef = rootID, rootRef
		}
	}
	if strings.EqualFold(parentID, childStr) {
		return nil, fmt.Errorf("%w: a report cannot be merged into itself", errMergeTarget)
	}

	if _, err := tx.Exec(ctx, `
update platform.feedback_tickets
set duplicate_of = $2, updated_at = now()
where duplicate_of = $1`, childStr, parentID); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
update platform.feedback_tickets
set status = 'duplicate',
    duplicate_of = $2,
    resolution = case when coalesce(resolution, '') = '' then $3 else resolution end,
    resolved_at = coalesce(resolved_at, now()),
    resolved_by_profile_id = coalesce(resolved_by_profile_id, $4::uuid),
    updated_at = now()
where id = $1`, childStr, parentID, "Merged into "+parentRef, actor.ID); err != nil {
		return nil, err
	}
	item, err := scanRow(tx.QueryRow(ctx, `select`+selectColumns+fromClause+` where f.id = $1`, childStr))
	if err != nil {
		return nil, err
	}
	var after []byte
	if err := tx.QueryRow(ctx,
		`select to_jsonb(f) from platform.feedback_tickets f where id = $1`, childStr,
	).Scan(&after); err != nil {
		return nil, err
	}
	if err := audit.InsertWithMeta(ctx, tx, actor, meta, "merge", "product_feedback", childStr,
		clip("Merged feedback "+item.Reference+" into "+parentRef, 200),
		json.RawMessage(before), json.RawMessage(after),
	); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *Repository) Rate(ctx context.Context, id, profileID string, score int, comment string) (*Item, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		//nolint:nilerr // malformed UUID matches no submission
		return nil, nil
	}
	item, err := scanRow(r.db.Pool().QueryRow(ctx, `
with updated as (
  update platform.feedback_tickets
  set csat = $3, csat_comment = $4, csat_at = now()
  where id = $1 and reporter_profile_id = $2::uuid
    and status in ('resolved', 'declined', 'duplicate')
    and not is_internal
  returning *
)
select`+selectColumns+`
from updated f
left join platform.product_feedback_screenshots s on s.feedback_id = f.id`,
		database.PgUUIDString(uid), profileID, score, comment))
	if err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	_ = r.hydrateReporter(ctx, &item)
	return &item, nil
}

// Activity is one entry in a ticket's history.
type Activity struct {
	At      time.Time        `json:"at"`
	Kind    string           `json:"kind"` // created | update | merge | delete | reply | rated | …
	Actor   string           `json:"actor,omitempty"`
	Summary string           `json:"summary"`
	Changes []ActivityChange `json:"changes,omitempty"`
}

// ActivityChange is one field an operator changed.
type ActivityChange struct {
	Field string `json:"field"`
	From  string `json:"from"`
	To    string `json:"to"`
}

// activityFields are the columns worth showing in a history diff, with the
// label the console prints. updated_at and the denormalised thread counters
// change on every write and would drown the signal.
var activityFields = []struct{ column, label string }{
	{"status", "Status"},
	{"priority", "Priority"},
	{"kind", "Kind"},
	{"severity", "Severity"},
	{"assignee_profile_id", "Assignee"},
	{"tags", "Tags"},
	{"is_internal", "Internal"},
	{"duplicate_of", "Merged into"},
	{"resolution", "Resolution"},
	{"admin_note", "Internal note"},
}

// Activity merges the ticket's audit rows, thread and rating into one
// oldest-first timeline.
func (r *Repository) Activity(ctx context.Context, item Item) ([]Activity, error) {
	out := []Activity{{At: item.CreatedAt, Kind: "created", Actor: firstNonEmptyString(item.ProfileName, item.ProfileEmail, item.ContactEmail), Summary: "Report filed"}}

	auditRows, err := audit.ListRecordActivity(ctx, r.db.Pool(), "product_feedback", item.ID, 500)
	if err != nil {
		return nil, err
	}
	actorIDs := make([]string, 0, len(auditRows))
	seenActors := make(map[string]struct{}, len(auditRows))
	for _, ar := range auditRows {
		if ar.ActorProfileID != "" {
			if _, dup := seenActors[ar.ActorProfileID]; !dup {
				seenActors[ar.ActorProfileID] = struct{}{}
				actorIDs = append(actorIDs, ar.ActorProfileID)
			}
		}
	}
	var actorLabels map[string]string
	if len(actorIDs) > 0 && r.profiles != nil {
		actorLabels, err = r.profiles.DisplayLabelsByIDs(ctx, actorIDs)
		if err != nil {
			return nil, err
		}
	}
	for _, ar := range auditRows {
		actor := firstNonEmptyString(actorLabels[ar.ActorProfileID], ar.ActorEmail)
		out = append(out, Activity{
			At:      ar.CreatedAt,
			Kind:    ar.Action,
			Actor:   actor,
			Summary: ar.Summary,
			Changes: diffActivity(ar.BeforeJSON, ar.AfterJSON),
		})
	}

	for _, rp := range item.Replies {
		summary := "Reporter replied"
		if rp.AuthorRole == "operator" {
			if rp.EmailSent {
				summary = "Replied to reporter (emailed)"
			} else {
				summary = "Replied to reporter"
			}
		}
		out = append(out, Activity{At: rp.CreatedAt, Kind: "reply", Actor: rp.AuthorName, Summary: summary})
	}
	if item.CSATAt != nil && item.CSAT != nil {
		out = append(out, Activity{
			At: *item.CSATAt, Kind: "rated", Actor: firstNonEmptyString(item.ProfileName, item.ProfileEmail),
			Summary: fmt.Sprintf("Reporter rated the answer %d/5", *item.CSAT),
		})
	}
	if err := r.labelActivityIDs(ctx, out); err != nil {
		return nil, err
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].At.Before(out[j].At) })
	return out, nil
}

// labelActivityIDs swaps the uuids in Assignee and Merged-into changes for an
// operator's name and a report's reference — what the audit snapshot stores
// is the foreign key, what the timeline reader wants is who and which.
func (r *Repository) labelActivityIDs(ctx context.Context, events []Activity) error {
	ids := map[string]string{}
	for _, ev := range events {
		for _, c := range ev.Changes {
			if c.Field != "Assignee" && c.Field != "Merged into" {
				continue
			}
			for _, v := range []string{c.From, c.To} {
				if _, err := database.ParseUUID(v); err == nil {
					ids[v] = ""
				}
			}
		}
	}
	if len(ids) == 0 {
		return nil
	}
	keys := make([]string, 0, len(ids))
	for k := range ids {
		keys = append(keys, k)
	}
	rows, err := r.db.Pool().Query(ctx, `
select f.id::text, coalesce(f.reference, '')
from platform.feedback_tickets f where f.id = any($1::text[])`, keys)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id, label string
		if err := rows.Scan(&id, &label); err != nil {
			return err
		}
		ids[id] = label
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if r.profiles != nil {
		profLabels, err := r.profiles.DisplayLabelsByIDs(ctx, keys)
		if err != nil {
			return err
		}
		for id, label := range profLabels {
			if ids[id] == "" && label != "" {
				ids[id] = label
			}
		}
	}
	for i := range events {
		for j := range events[i].Changes {
			c := &events[i].Changes[j]
			if label := ids[c.From]; label != "" {
				c.From = label
			}
			if label := ids[c.To]; label != "" {
				c.To = label
			}
		}
	}
	return nil
}

// diffActivity compares two to_jsonb snapshots over activityFields.
func diffActivity(before, after []byte) []ActivityChange {
	if len(before) == 0 || len(after) == 0 {
		return nil
	}
	var b, a map[string]any
	if json.Unmarshal(before, &b) != nil || json.Unmarshal(after, &a) != nil {
		return nil
	}
	var out []ActivityChange
	for _, f := range activityFields {
		from, to := activityValue(b[f.column]), activityValue(a[f.column])
		if from != to {
			out = append(out, ActivityChange{Field: f.label, From: from, To: to})
		}
	}
	return out
}

func activityValue(v any) string {
	switch t := v.(type) {
	case nil:
		return ""
	case string:
		return clip(t, 160)
	case bool:
		if t {
			return "yes"
		}
		return "no"
	case []any:
		parts := make([]string, 0, len(t))
		for _, p := range t {
			parts = append(parts, fmt.Sprint(p))
		}
		return strings.Join(parts, ", ")
	default:
		return fmt.Sprint(t)
	}
}

// SavedReply is one canned answer for the reply composer.
type SavedReply struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Body      string    `json:"body"`
	UseCount  int       `json:"useCount"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// SavedReplies lists the team's canned answers, most used first.
func (r *Repository) SavedReplies(ctx context.Context) ([]SavedReply, error) {
	rows, err := r.db.Pool().Query(ctx, `
select id::text, title, body, use_count, updated_at
from platform.feedback_saved_replies
order by use_count desc, lower(title)
limit 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SavedReply{}
	for rows.Next() {
		var s SavedReply
		if err := rows.Scan(&s.ID, &s.Title, &s.Body, &s.UseCount, &s.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func (r *Repository) SaveReply(ctx context.Context, id, title, body, actorID string) (*SavedReply, error) {
	var s SavedReply
	var err error
	if id == "" {
		err = r.db.Pool().QueryRow(ctx, `
insert into platform.feedback_saved_replies (title, body, created_by)
values ($1, $2, nullif($3, '')::uuid)
returning id::text, title, body, use_count, updated_at`, title, body, actorID,
		).Scan(&s.ID, &s.Title, &s.Body, &s.UseCount, &s.UpdatedAt)
	} else {
		uid, perr := database.ParseUUID(id)
		if perr != nil {
			//nolint:nilerr // malformed UUID matches no saved reply
			return nil, nil
		}
		err = r.db.Pool().QueryRow(ctx, `
update platform.feedback_saved_replies
set title = $2, body = $3, updated_at = now()
where id = $1
returning id::text, title, body, use_count, updated_at`, uid, title, body,
		).Scan(&s.ID, &s.Title, &s.Body, &s.UseCount, &s.UpdatedAt)
	}
	if err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	return &s, nil
}

func (r *Repository) DeleteSavedReply(ctx context.Context, id string) (bool, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		//nolint:nilerr // malformed UUID deletes no saved reply
		return false, nil
	}
	tag, err := r.db.Pool().Exec(ctx, `delete from platform.feedback_saved_replies where id = $1`, uid)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) MarkSavedReplyUsed(ctx context.Context, id string) error {
	uid, err := database.ParseUUID(id)
	if err != nil {
		//nolint:nilerr // malformed UUID is a no-op for usage counter
		return nil
	}
	_, err = r.db.Pool().Exec(ctx,
		`update platform.feedback_saved_replies set use_count = use_count + 1 where id = $1`, uid)
	return err
}

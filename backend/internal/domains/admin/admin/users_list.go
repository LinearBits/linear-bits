package admin

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// maxUserSearchLen bounds the free-text account search. Long enough for any
// real email, short enough that a pasted blob cannot become a slow LIKE.
const maxUserSearchLen = 200

// userListSorts maps the API's sort keys to the ORDER BY expression. The map is
// the whitelist: anything else is refused before it can reach SQL. profiles has
// no last-active column, so there is no `last_active` sort.
var userListSorts = map[string]string{
	"created_at":   "created_at",
	"email":        "lower(email)",
	"display_name": "lower(display_name)",
}

// parseListUsersQuery validates the account directory's filters. Pagination is
// parsed separately (parsePagination) and merged by the caller.
func parseListUsersQuery(q url.Values) (listUsersFilter, error) {
	f := listUsersFilter{
		Email:  strings.TrimSpace(q.Get("email")),
		PlanID: strings.TrimSpace(q.Get("plan_id")),
		Status: strings.TrimSpace(q.Get("subscription_status")),
		Query:  strings.TrimSpace(q.Get("q")),
		Sort:   "created_at",
		Dir:    "desc",
	}
	if len(f.Query) > maxUserSearchLen || len(f.Email) > maxUserSearchLen {
		return f, errors.New("search is too long")
	}
	f.AccountStatus = strings.TrimSpace(q.Get("account_status"))
	if f.AccountStatus != "" && f.AccountStatus != "active" && f.AccountStatus != "suspended" {
		return f, errors.New("invalid account_status")
	}
	if raw := q.Get("is_admin"); raw != "" {
		value, err := strconv.ParseBool(raw)
		if err != nil {
			return f, errors.New("invalid is_admin")
		}
		f.StaffFilter = &value
	}
	var err error
	if f.JoinedAfter, err = parseJoinedBound(q.Get("joined_after"), false); err != nil {
		return f, errors.New("invalid joined_after")
	}
	if f.JoinedBefore, err = parseJoinedBound(q.Get("joined_before"), true); err != nil {
		return f, errors.New("invalid joined_before")
	}
	if f.JoinedAfter != nil && f.JoinedBefore != nil && !f.JoinedAfter.Before(*f.JoinedBefore) {
		return f, errors.New("joined_after must be before joined_before")
	}
	if raw := strings.TrimSpace(q.Get("sort")); raw != "" {
		if _, ok := userListSorts[raw]; !ok {
			return f, errors.New("invalid sort")
		}
		f.Sort = raw
		// Text columns read naturally A→Z; the default stays newest first.
		if raw != "created_at" {
			f.Dir = "asc"
		}
	}
	if raw := strings.TrimSpace(q.Get("dir")); raw != "" {
		if raw != "asc" && raw != "desc" {
			return f, errors.New("invalid dir")
		}
		f.Dir = raw
	}
	return f, nil
}

// parseJoinedBound reads a signup-date bound. A bare date is a whole UTC day,
// inclusive at both ends: `joined_before=2026-10-01` keeps accounts created on
// the 1st, so the bound becomes the next midnight (compared with `<`). A full
// RFC 3339 timestamp is used as given.
func parseJoinedBound(raw string, upper bool) (*time.Time, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	if day, err := time.Parse("2006-01-02", raw); err == nil {
		if upper {
			day = day.AddDate(0, 0, 1)
		}
		return &day, nil
	}
	ts, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		return nil, err
	}
	ts = ts.UTC()
	return &ts, nil
}

// buildListUsersWhere is the account directory's WHERE clause. Pure so the SQL
// shape is unit-testable without a database.
func buildListUsersWhere(f listUsersFilter) (string, []any) {
	where := []string{"is_anonymous = false"}
	args := []any{}
	add := func(clause string, value any) {
		args = append(args, value)
		where = append(where, strings.ReplaceAll(clause, "$?", fmt.Sprintf("$%d", len(args))))
	}
	if f.Query != "" {
		// A pasted profile id is an exact lookup, so the operator coming from an
		// audit row or a support ticket lands on that one account.
		if uid, err := database.ParseUUID(f.Query); err == nil {
			add("id = $?", uid)
		} else {
			add(`(lower(email) like $? escape '\' or lower(display_name) like $? escape '\')`,
				likeContains(strings.ToLower(f.Query)))
		}
	}
	if f.Email != "" {
		add(`lower(email) like $? escape '\'`, likeContains(strings.ToLower(f.Email)))
	}
	if f.PlanID != "" {
		add("plan_id = $?", f.PlanID)
	}
	if f.Status != "" {
		add("subscription_status = $?", f.Status)
	}
	if f.AccountStatus != "" {
		add("account_status = $?", f.AccountStatus)
	}
	if f.StaffFilter != nil {
		add("(is_admin or coalesce(admin_role, '') in ('owner', 'admin', 'support', 'editor')) = $?", *f.StaffFilter)
	}
	if f.JoinedAfter != nil {
		add("created_at >= $?", *f.JoinedAfter)
	}
	if f.JoinedBefore != nil {
		add("created_at < $?", *f.JoinedBefore)
	}
	return strings.Join(where, " AND "), args
}

// listUsersOrderBy is the ORDER BY for a validated filter. The id tiebreaker
// keeps paging stable when many rows share a sort value; accounts without an
// email sort last either way.
func listUsersOrderBy(f listUsersFilter) string {
	expr, ok := userListSorts[f.Sort]
	if !ok {
		expr = "created_at"
	}
	dir := "desc"
	if f.Dir == "asc" {
		dir = "asc"
	}
	return fmt.Sprintf("%s %s nulls last, id %s", expr, dir, dir)
}

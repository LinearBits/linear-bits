package admin

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

var errUserLearningNotFound = errors.New("user not found")

type userLearningBlockError struct {
	block string
	err   error
}

func (e *userLearningBlockError) Error() string {
	return "learning " + e.block + " failed: " + e.err.Error()
}
func (e *userLearningBlockError) Unwrap() error { return e.err }

func (h *Handler) tableExists(ctx context.Context, name string) (bool, error) {
	t, err := h.firstExistingTable(ctx, name)
	return t != "", err
}

func (h *Handler) buildUserLearningView(
	ctx context.Context,
	actor *identitykit.Profile,
	id string,
	uid pgtype.UUID,
) (userLearningView, error) {
	if h.h1.Profiles == nil {
		return userLearningView{}, errH1PortsUnavailable
	}
	xp, termsVersion, found, err := h.h1.Profiles.GetProfileXPAndTerms(ctx, uid)
	if err != nil {
		return userLearningView{}, err
	}
	if !found {
		return userLearningView{}, errUserLearningNotFound
	}

	view := userLearningView{ProfileID: id}
	blocks := []struct {
		name string
		dst  *map[string]any
		read func(context.Context, pgtype.UUID) (map[string]any, error)
	}{
		{"progress", &view.Progress, func(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
			return h.learningProgressBlock(ctx, uid, xp)
		}},
		{"enrollments", &view.Enrollments, h.learningEnrollmentsBlock},
		{"reviews", &view.Reviews, h.learningReviewsBlock},
		{"counts", &view.Counts, h.learningCountsBlock},
		{"mail", &view.Mail, h.learningMailBlock},
		{"terms", &view.Terms, func(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
			return h.learningTermsBlock(ctx, uid, termsVersion)
		}},
		{"identities", &view.Identities, h.learningIdentitiesBlock},
		{"referral", &view.Referral, h.learningReferralBlock},
		{"usage", &view.Usage, func(ctx context.Context, _ pgtype.UUID) (map[string]any, error) {
			if !actor.IsPlatformOwner() {
				return unavailableBlock(), nil
			}
			return h.learningUsageBlock(ctx, database.PgUUIDString(uid))
		}},
	}
	for _, b := range blocks {
		out, err := b.read(ctx, uid)
		if err != nil {
			return userLearningView{}, &userLearningBlockError{block: b.name, err: err}
		}
		*b.dst = out
	}
	return view, nil
}

// ---- progress ---------------------------------------------------------------

func (h *Handler) learningProgressBlock(ctx context.Context, uid pgtype.UUID, xp int) (map[string]any, error) {
	if h.h2.Learning == nil {
		return nil, errH2PortsUnavailable
	}
	avail, attempted, solved, lastActivity, err := h.h2.Learning.GetProblemProgress(ctx, uid)
	if err != nil || !avail {
		return unavailableBlock(), err
	}
	streak, active30, lastDay, err := h.learningActivityDays(ctx, uid)
	if err != nil {
		return nil, err
	}
	if lastDay != nil && (lastActivity == nil || lastDay.After(*lastActivity)) {
		lastActivity = lastDay
	}
	return map[string]any{
		"available":      true,
		"attempted":      attempted,
		"solved":         solved,
		"lastActivityAt": lastActivity,
		"xpTotal":        xp,
		"streakDays":     streak,
		"activeDays30":   active30,
	}, nil
}

// learningActivityDays reads the learner's study days (learning_activity_days,
// migration 281) and derives the current daily streak the same way the
// learner's dashboard does: consecutive UTC days ending today or yesterday.
func (h *Handler) learningActivityDays(ctx context.Context, uid pgtype.UUID) (streak, active30 int, last *time.Time, err error) {
	if h.h2.Learning == nil {
		return 0, 0, nil, errH2PortsUnavailable
	}
	avail, days, err := h.h2.Learning.ListActivityDays(ctx, uid)
	if err != nil || !avail {
		return 0, 0, nil, err
	}
	now := time.Now().UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	cutoff := today.AddDate(0, 0, -30)
	for _, d := range days {
		if !d.Before(cutoff) {
			active30++
		}
	}
	if len(days) > 0 {
		d := days[0]
		last = &d
	}
	return dailyStreakFrom(days, today), active30, last, nil
}

// ---- enrollments ------------------------------------------------------------

func (h *Handler) learningEnrollmentsBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	if h.h2.Learning == nil {
		return nil, errH2PortsUnavailable
	}
	avail, rows, err := h.h2.Learning.ListCourseEnrollments(ctx, uid, 100)
	if err != nil || !avail {
		return unavailableBlock(), err
	}
	items := make([]map[string]any, 0, len(rows))
	for _, r := range rows {
		status := "active"
		if r.Completed {
			status = "completed"
		}
		items = append(items, map[string]any{
			"courseId": r.CourseID, "status": status, "progress": r.Progress,
			"enrolledAt": r.EnrolledAt, "updatedAt": r.UpdatedAt,
		})
	}
	return map[string]any{"available": true, "items": items}, nil
}

// ---- reviews ----------------------------------------------------------------

func (h *Handler) learningReviewsBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	if h.h2.Learning == nil {
		return nil, errH2PortsUnavailable
	}
	avail, due, scheduled, err := h.h2.Learning.GetReviewScheduleCounts(ctx, uid)
	if err != nil || !avail {
		return unavailableBlock(), err
	}
	return map[string]any{"available": true, "due": due, "scheduled": scheduled}, nil
}

// ---- counts -----------------------------------------------------------------

func (h *Handler) learningCountsBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	if h.h2.Learning == nil || h.h2.ProblemCanvas == nil || h.h2.Prep == nil || h.h2.Credential == nil {
		return nil, errH2PortsUnavailable
	}
	learningCounts, err := h.h2.Learning.CountLearningTablesIfExists(ctx, uid)
	if err != nil {
		return nil, err
	}
	canvases, err := h.h2.ProblemCanvas.CountForProfileIfExists(ctx, uid)
	if err != nil {
		return nil, err
	}
	prepPlans, err := h.h2.Prep.CountPlansForProfileIfExists(ctx, uid)
	if err != nil {
		return nil, err
	}
	creds, err := h.h2.Credential.CountForProfileIfExists(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := map[string]any{
		"notes":         nil,
		"bookmarks":     nil,
		"tags":          nil,
		"studyCanvases": nil,
		"prepPlans":     nil,
		"credentials":   nil,
		"submissions":   nil,
	}
	for k, v := range learningCounts {
		if v != nil {
			out[k] = *v
		}
	}
	if canvases != nil {
		out["studyCanvases"] = *canvases
	}
	if prepPlans != nil {
		out["prepPlans"] = *prepPlans
	}
	if creds != nil {
		out["credentials"] = *creds
	}
	return out, nil
}

// ---- mail -------------------------------------------------------------------

func (h *Handler) learningMailBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	if h.h2.Reminders == nil || h.h2.LearnDrip == nil {
		return nil, errH2PortsUnavailable
	}
	out := map[string]any{
		"available": false, "reminders": nil, "drip": nil,
		"notifications": nil, "recentLifecycle": []map[string]any{},
	}
	if view, found, avail, err := h.h2.Reminders.GetPreferenceForProfile(ctx, uid); err != nil {
		return nil, err
	} else if avail {
		out["available"] = true
		if found {
			out["reminders"] = map[string]any{
				"optedIn": view.OptedIn, "cadence": view.Cadence, "timezone": view.Timezone,
				"quietHoursStart": view.QuietHoursStart, "quietHoursEnd": view.QuietHoursEnd,
				"optedInAt": view.OptedInAt, "optedOutAt": view.OptedOutAt, "updatedAt": view.UpdatedAt,
			}
		}
	}
	if outAt, createdAt, found, avail, err := h.h2.LearnDrip.GetDripPreferenceForProfile(ctx, uid); err != nil {
		return nil, err
	} else if avail {
		out["available"] = true
		if found {
			out["drip"] = map[string]any{"optedOut": outAt != nil, "optedOutAt": outAt, "createdAt": createdAt}
		}
	}
	if ok, err := notificationemail.HasPreferencesTable(ctx, h.db.Pool()); err != nil {
		return nil, err
	} else if ok {
		out["available"] = true
		prefs, err := notificationemail.ListCandidatePreferences(ctx, h.db.Pool(), uid, 200)
		if err != nil {
			return nil, err
		}
		items := make([]map[string]any, 0, len(prefs))
		for _, p := range prefs {
			items = append(items, map[string]any{
				"event": p.Event, "channel": p.Channel, "cadence": p.Cadence, "enabled": p.Enabled,
				"timezone": p.Timezone, "quietHoursStart": p.QuietHoursStart, "quietHoursEnd": p.QuietHoursEnd, "updatedAt": p.UpdatedAt,
			})
		}
		out["notifications"] = items
	}
	if lifeRows, avail, err := h.h2.LearnDrip.ListRecentLifecycleMailForProfile(ctx, uid, 10); err != nil {
		return nil, err
	} else if avail {
		out["available"] = true
		items := make([]map[string]any, 0, len(lifeRows))
		for _, r := range lifeRows {
			// The table records a send, never a bounce, so every row is "sent".
			items = append(items, map[string]any{"kind": r.Kind, "sentAt": r.SentAt, "status": "sent"})
		}
		out["recentLifecycle"] = items
	}
	return out, nil
}

// ---- terms ------------------------------------------------------------------

func (h *Handler) learningTermsBlock(ctx context.Context, uid pgtype.UUID, profileVersion *string) (map[string]any, error) {
	ok, err := h.h1.Profiles.HasTermsAcceptancesTable(ctx)
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	latest, err := h.h1.Profiles.LatestTermsAcceptance(ctx, uid)
	if err != nil {
		return nil, err
	}
	version := latest.Version
	if version == nil {
		version = profileVersion
	}
	return map[string]any{
		"available": true, "version": version, "acceptedAt": latest.AcceptedAt, "surface": latest.Surface,
		"profileVersion": profileVersion,
	}, nil
}

// ---- identities -------------------------------------------------------------

func (h *Handler) learningIdentitiesBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	ok, err := h.h1.Auth.HasAuthIdentitiesTable(ctx)
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	rows, err := h.h1.Auth.ListAuthIdentitiesForProfile(ctx, uid)
	if err != nil {
		return nil, err
	}
	items := make([]map[string]any, 0, len(rows))
	for _, r := range rows {
		items = append(items, map[string]any{
			"provider": r.Provider, "verified": r.EmailVerified || r.PhoneVerified,
			"createdAt": r.CreatedAt, "lastUsedAt": r.UpdatedAt,
		})
	}
	return map[string]any{"available": true, "items": items}, nil
}

// ---- referral ---------------------------------------------------------------

func (h *Handler) learningReferralBlock(ctx context.Context, uid pgtype.UUID) (map[string]any, error) {
	ok, err := h.tableExists(ctx, "platform.referral_codes")
	if err != nil || !ok {
		return unavailableBlock(), err
	}
	var code *string
	err = h.db.Pool().QueryRow(ctx, `select code from platform.referral_codes where profile_id = $1`, uid).Scan(&code)
	if err != nil && !database.IsNoRows(err) {
		return nil, err
	}
	var claims, rewarded int
	if err := h.db.Pool().QueryRow(ctx, `
select count(*)::int, count(*) filter (where referrer_rewarded_at is not null)::int
from platform.comp_invitations
where source = 'referral' and referrer_profile_id = $1`, uid).Scan(&claims, &rewarded); err != nil {
		return nil, err
	}
	return map[string]any{"available": true, "code": code, "claims": claims, "rewardsGranted": rewarded}, nil
}

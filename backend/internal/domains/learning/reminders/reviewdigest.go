package reminders

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5"
)

// reviewDigestReason is why the digest fired. It is stored on the ledger row so
// "why did I get this email" is answerable after the fact.
type reviewDigestReason string

const (
	reasonReviewsDue       reviewDigestReason = "reviews_due"
	reasonInactive         reviewDigestReason = "inactive"
	reasonWeeklySummary    reviewDigestReason = "weekly_summary"
	reasonUnfinishedRun    reviewDigestReason = "unfinished_first_run"
	reasonNothing          reviewDigestReason = "nothing_to_report"
	reasonNoSyncedProgress reviewDigestReason = "no_synced_progress"
	// reasonStreakAtRisk: an activity-day streak (migration 281) runs through
	// yesterday and nothing has happened today. Works for Free accounts, whose
	// review state never syncs.
	reasonStreakAtRisk reviewDigestReason = "streak_at_risk"
)

// reviewSignal is everything the digest can honestly say. Every field is
// computed from server-side rows; there is no client FSRS state here and the
// copy never implies otherwise.
type reviewSignal struct {
	// DueCount is review_schedule rows whose `due` has passed. It only exists
	// for learners who sync — a signed-out session's FSRS state never leaves the
	// device, so it is not and cannot be included.
	DueCount int
	// TrackedCount is the size of the synced review queue, due or not. Zero means
	// "this account has never synced review state", which is not the same as
	// "nothing is due" and is handled differently.
	TrackedCount int
	// LastActivityAt is the newest synced attempt or progress timestamp.
	LastActivityAt *time.Time
	// AccountCreatedAt and judged-submission state come from the durable account
	// and problem_submissions rows. They drive the one-time first-run reminder.
	AccountCreatedAt     time.Time
	HasJudgedSubmission  bool
	FirstRunReminderSent bool
	// StreakThroughYesterday is the run of consecutive activity days ending
	// yesterday on the learner's calendar, and ActiveToday whether today already
	// has one. Both come from learning_activity_days, which every signed-in plan
	// writes.
	StreakThroughYesterday int
	ActiveToday            bool
}

// reminderSettings is the slice of a learner's opt-in the scheduler needs to
// decide *whether* and *when* to build a digest. Quiet hours are still applied
// at enqueue and again at delivery by the same ScheduledAt path every other
// notification email uses; the scheduler reads them only so a study_time shift
// (reviewdigest_ml.go) never moves a digest into them.
type reminderSettings struct {
	ProfileID       string
	OptedIn         bool
	Cadence         string
	Timezone        string
	QuietHoursStart string
	QuietHoursEnd   string
}

// learningReminderPreference resolves the review-digest preference from the
// learning opt-in table. A missing row is a hard "no": reminders are opt-in and
// the absence of a decision is not consent.
func learningReminderPreference(
	ctx context.Context,
	db notificationemail.DBTX,
	profileID string,
) (notificationemail.Preference, error) {
	preference := notificationemail.Preference{
		Event:    notificationemail.EventReviewDigest,
		Cadence:  "off",
		Enabled:  false,
		Timezone: "UTC",
	}
	var optedIn bool
	err := db.QueryRow(ctx, `
		select pref.opted_in, pref.cadence,
		  coalesce(nullif(btrim(pref.timezone), ''), 'UTC'),
		  coalesce(to_char(pref.quiet_hours_start, 'HH24:MI'), ''),
		  coalesce(to_char(pref.quiet_hours_end, 'HH24:MI'), '')
		from public.learning_reminder_preferences pref
		where pref.profile_id=$1::uuid`,
		profileID,
	).Scan(
		&optedIn,
		&preference.Cadence,
		&preference.Timezone,
		&preference.QuietHoursStart,
		&preference.QuietHoursEnd,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return notificationemail.Preference{
			Event: notificationemail.EventReviewDigest, Cadence: "off", Enabled: false, Timezone: "UTC",
		}, nil
	}
	if err != nil {
		return preference, fmt.Errorf("resolve review reminder preference: %w", err)
	}
	if !optedIn {
		preference.Cadence = "off"
	}
	preference.Enabled = optedIn
	return preference, nil
}

// Preferences is the learning opt-in the notification email outbox asks
// before it queues or delivers a review digest, progress summary or product
// update; internal/app passes it to the outbox worker.
type Preferences struct{}

// Preference answers for the learning events and leaves the rest to the
// outbox's own preferences.
func (Preferences) Preference(ctx context.Context, db notificationemail.DBTX, profileID, event string) (notificationemail.Preference, bool, error) {
	switch event {
	case notificationemail.EventReviewDigest:
		preference, err := learningReminderPreference(ctx, db, profileID)
		return preference, true, err
	case notificationemail.EventProgressSummary, notificationemail.EventProductUpdates:
		preference, err := learningEngagementPreference(ctx, db, profileID, event)
		return preference, true, err
	}
	return notificationemail.Preference{}, false, nil
}

// reviewDigestDedupeKey is the outbox dedupe key. It is the learner's LOCAL
// date, so the outbox unique index enforces one digest per learner per local
// day even if the ledger claim is somehow bypassed.
func reviewDigestDedupeKey(localDate time.Time) string {
	return "review-digest:" + localDate.Format("2006-01-02")
}

// reviewDigestSubject stays under 240 chars and single-line by construction;
// normalizeParams rejects anything else.
func reviewDigestSubject(signal reviewSignal, reason reviewDigestReason) string {
	if reason == reasonReviewsDue {
		if signal.DueCount == 1 {
			return "1 review is ready in LinearBits"
		}
		return strconv.Itoa(signal.DueCount) + " reviews are ready in LinearBits"
	}
	if reason == reasonWeeklySummary {
		return "Your weekly LinearBits practice summary"
	}
	if reason == reasonUnfinishedRun {
		return "Start your first saved practice in LinearBits"
	}
	if reason == reasonStreakAtRisk {
		return "Keep your " + strconv.Itoa(signal.StreakThroughYesterday) + "-day streak alive today"
	}
	return "Your LinearBits practice is ready when you are"
}

// reviewDigestBody writes the plain-text email. Two rules govern this copy:
// every number is one this process actually measured, and the limits of those
// numbers are stated in the mail rather than assumed away.
func reviewDigestBody(
	signal reviewSignal,
	reason reviewDigestReason,
	localNow time.Time,
	baseURL, unsubscribeURL string,
) string {
	var b strings.Builder
	b.WriteString("Hello,\n\n")
	switch reason {
	case reasonReviewsDue:
		b.WriteString("Your review queue is ready.\n")
		if signal.DueCount == 1 {
			b.WriteString("Due now: 1 problem.\n")
		} else {
			fmt.Fprintf(&b, "Due now: %d problems.\n", signal.DueCount)
		}
	case reasonWeeklySummary:
		b.WriteString("Here is your weekly practice snapshot.\n")
		if signal.TrackedCount == 0 {
			b.WriteString("No review problems are synced to your account yet.\n")
		} else if signal.TrackedCount == 1 {
			b.WriteString("Synced review queue: 1 problem.\n")
		} else {
			fmt.Fprintf(&b, "Synced review queue: %d problems.\n", signal.TrackedCount)
		}
		b.WriteString("Due now: 0 problems.\n")
		if signal.LastActivityAt != nil {
			fmt.Fprintf(&b, "Last synced practice: %s.\n",
				practiceAge(signal.LastActivityAt, localNow))
		}
	case reasonStreakAtRisk:
		fmt.Fprintf(&b, "You have practiced %d days in a row, and today is still open.\n", signal.StreakThroughYesterday)
		b.WriteString("A practice review or sandbox run before the end of your local day keeps the streak going.\n")
	case reasonUnfinishedRun:
		b.WriteString("Your first saved practice is waiting.\n")
		b.WriteString("No code run with a result has been saved to your account yet. Run any available practice problem to begin your saved practice history.\n")
	default:
		b.WriteString("Your saved practice is ready when you are.\n")
		if signal.LastActivityAt != nil {
			fmt.Fprintf(&b, "Last synced practice: %s.\n",
				practiceAge(signal.LastActivityAt, localNow))
		}
	}
	b.WriteString("\nPrepare for interviews by explaining your approach, testing edge cases, and comparing time and space complexity.\n")
	if base := strings.TrimRight(strings.TrimSpace(baseURL), "/"); base != "" {
		b.WriteString("\nContinue in LinearBits:\n" + base + "/learn\n")
	}
	b.WriteString(mail.PracticeSuggestionsText(baseURL))
	// "counts" would only cover the due-review line; the inactivity line reports a
	// number too, and it is just as blind to unsynced practice.
	b.WriteString(
		"\nAbout this summary\n" +
			"Only practice synced to your account is included. " +
			"Practice completed while signed out stays on that device and is not counted here.\n",
	)
	b.WriteString(
		"\n— LinearBits\n" +
			"You’re receiving this because review reminders are turned on for your account.\n" +
			"Turn off review reminders (no sign-in required):\n" + unsubscribeURL + "\n",
	)
	return b.String()
}

// practiceAge names the practice day on the learner's calendar. Elapsed whole
// days called practice at 23:00 yesterday "today" in a 09:00 mail.
func practiceAge(at *time.Time, localNow time.Time) string {
	days := 0
	if at != nil {
		y, m, d := at.In(localNow.Location()).Date()
		ny, nm, nd := localNow.Date()
		days = int(time.Date(ny, nm, nd, 0, 0, 0, 0, time.UTC).Sub(time.Date(y, m, d, 0, 0, 0, 0, time.UTC)) / (24 * time.Hour))
	}
	if days <= 0 {
		return "today"
	}
	if days == 1 {
		return "1 day ago"
	}
	return strconv.Itoa(days) + " days ago"
}

// daysSince is whole local days, floored, and never negative.
func daysSince(at *time.Time, localNow time.Time) int {
	if at == nil {
		return 0
	}
	elapsed := localNow.Sub(at.In(localNow.Location()))
	if elapsed <= 0 {
		return 0
	}
	return int(elapsed / (24 * time.Hour))
}

package retention

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type fakeExec struct {
	batches map[string][]int64 // target -> rows removed per call
	fail    map[string]bool
	calls   map[string]int
	cutoffs map[string]time.Time
	limits  map[string]int
}

func (f *fakeExec) DeleteBatch(_ context.Context, t Target, cutoff time.Time, limit int) (int64, error) {
	f.calls[t.Name]++
	f.cutoffs[t.Name] = cutoff
	f.limits[t.Name] = limit
	if f.fail[t.Name] {
		return 0, errors.New("boom")
	}
	seq := f.batches[t.Name]
	if len(seq) == 0 {
		return 0, nil
	}
	n := seq[0]
	f.batches[t.Name] = seq[1:]
	return n, nil
}

func testTargets() []Target {
	return append(Targets(stubGuestPurge),
		AuthTokenTarget("password_reset_tokens", stubGuestPurge),
		AuthTokenTarget("email_activation_tokens", stubGuestPurge),
		AuthTokenTarget("daily_challenge_attempts", stubGuestPurge),
		OutboxTarget("notification_email_outbox", stubGuestPurge),
		OutboxTarget("calendly_booking_outbox", stubGuestPurge),
		EngagementTarget(stubGuestPurge),
		OutboxTarget("learning_email_preference_changes", stubGuestPurge),
		OutboxTarget("admin_feedback_digest_deliveries", stubGuestPurge),
		OutboxTarget("admin_product_update_campaigns", stubGuestPurge),
		ProblemCanvasVersionsTarget(stubGuestPurge),
	)
}

func newSweeper(f *fakeExec, now time.Time) *Sweeper {
	return &Sweeper{
		exec:    f,
		targets: testTargets(),
		now:     func() time.Time { return now },
		pause:   func(context.Context, time.Duration) {},
	}
}

func fake() *fakeExec {
	return &fakeExec{
		batches: map[string][]int64{}, fail: map[string]bool{},
		calls: map[string]int{}, cutoffs: map[string]time.Time{}, limits: map[string]int{},
	}
}

func TestPassDrainsFullBatchesAndStopsOnAShortOne(t *testing.T) {
	f := fake()
	f.batches["password_reset_tokens"] = []int64{batchSize, batchSize, 7}
	removed := newSweeper(f, time.Now()).Pass(context.Background())
	if removed["password_reset_tokens"] != 2*batchSize+7 || f.calls["password_reset_tokens"] != 3 {
		t.Fatalf("removed=%v calls=%v", removed, f.calls)
	}
}

func TestRetentionTargetNamesAreUnique(t *testing.T) {
	tables := make(map[string]string)
	for _, target := range testTargets() {
		if other, exists := tables[target.Name]; exists {
			t.Errorf("retention targets %s and %s share name %q", other, target.Table, target.Name)
		}
		tables[target.Name] = target.Table
	}
}

func TestPassCapsTheWorkOfOnePass(t *testing.T) {
	f := fake()
	seq := make([]int64, maxBatchesPerPass*2)
	for i := range seq {
		seq[i] = batchSize
	}
	f.batches["notification_email_outbox"] = seq
	newSweeper(f, time.Now()).Pass(context.Background())
	if got := f.calls["notification_email_outbox"]; got != maxBatchesPerPass {
		t.Fatalf("batches in one pass = %d, want %d", got, maxBatchesPerPass)
	}
}

func TestAFailingTargetDoesNotStopTheOthersOrSpin(t *testing.T) {
	f := fake()
	f.fail["password_reset_tokens"] = true
	f.batches["email_activation_tokens"] = []int64{3}
	removed := newSweeper(f, time.Now()).Pass(context.Background())
	if f.calls["password_reset_tokens"] != 1 {
		t.Fatalf("a failing target was retried %d times in one pass", f.calls["password_reset_tokens"])
	}
	if removed["email_activation_tokens"] != 3 {
		t.Fatalf("the next target did not run: %v", removed)
	}
}

func TestEachTargetUsesItsOwnWindow(t *testing.T) {
	t.Setenv("AUTH_TOKEN_RETENTION_DAYS", "10")
	t.Setenv("NOTIFICATION_OUTBOX_RETENTION_DAYS", "100")
	f := fake()
	now := time.Date(2026, 10, 1, 12, 0, 0, 0, time.UTC)
	newSweeper(f, now).Pass(context.Background())
	if got, want := f.cutoffs["password_reset_tokens"], now.AddDate(0, 0, -10); !got.Equal(want) {
		t.Errorf("token cutoff = %v, want %v", got, want)
	}
	if got, want := f.cutoffs["notification_email_outbox"], now.AddDate(0, 0, -100); !got.Equal(want) {
		t.Errorf("outbox cutoff = %v, want %v", got, want)
	}
}

func TestAnOutOfRangeWindowFallsBackInsteadOfDisablingRetention(t *testing.T) {
	t.Setenv("AUTH_TOKEN_RETENTION_DAYS", "0")
	t.Setenv("NOTIFICATION_OUTBOX_RETENTION_DAYS", "nonsense")
	for _, target := range testTargets() {
		if target.Window < 7*24*time.Hour {
			t.Fatalf("%s window = %v", target.Name, target.Window)
		}
	}
}

func targetNamed(t *testing.T, name string) Target {
	t.Helper()
	for _, target := range testTargets() {
		if target.Name == name {
			return target
		}
	}
	t.Fatalf("no retention target %q", name)
	return Target{}
}

// Every first visit creates a guest profile and nothing ever removed one. The
// purge runs the erasure plan per guest, so it goes in small batches, and its
// window never drops inside the 30-day session lifetime, where a guest's cookie
// could still lead back to the row.
func TestAbandonedGuestsArePurgedInSmallBatchesOutsideTheSessionLifetime(t *testing.T) {
	t.Setenv("GUEST_PROFILE_RETENTION_DAYS", "7")
	guests := targetNamed(t, "abandoned_guest_profiles")
	if guests.Purge == nil {
		t.Fatal("guest profiles have no purge; a ctid delete would skip the erasure plan")
	}
	if guests.Window < minGuestDays*24*time.Hour {
		t.Fatalf("guest window = %v, inside the session lifetime", guests.Window)
	}
	f := fake()
	f.batches["abandoned_guest_profiles"] = []int64{guestBatchSize, guestBatchSize, 3}
	removed := newSweeper(f, time.Now()).Pass(context.Background())
	// The short batch may have skipped guests, so the pass asks once more.
	if removed["abandoned_guest_profiles"] != 2*guestBatchSize+3 || f.calls["abandoned_guest_profiles"] != 4 {
		t.Fatalf("removed=%v calls=%v", removed, f.calls)
	}
	if f.limits["abandoned_guest_profiles"] != guestBatchSize || f.limits["password_reset_tokens"] != batchSize {
		t.Fatalf("batch limits = %v", f.limits)
	}
}

// Booking notices are wired through their owner purge on the outbox window.
func TestFinishedBookingNoticesAgeOut(t *testing.T) {
	outbox := targetNamed(t, "calendly_booking_outbox")
	if outbox.Purge == nil || !outbox.StopOnShort || outbox.Window != defaultOutboxDays*24*time.Hour {
		t.Fatalf("booking notice target = %+v", outbox)
	}
}

// Another domain's target is swept with the sign-in token window.
func TestOwnedTargetsAreSweptWithTheTokenWindow(t *testing.T) {
	var cutoff time.Time
	purge := func(_ context.Context, _ *database.DB, c time.Time, _ int) (int64, error) {
		cutoff = c
		return 0, nil
	}
	s := NewSweeperWithAlerts(&database.DB{}, nil, nil, AuthTokenTarget("owned", purge))
	s.targets = s.targets[len(s.targets)-1:]
	now := time.Now()
	s.now = func() time.Time { return now }
	s.Pass(context.Background())
	if want := now.Add(-defaultAuthTokenDays * 24 * time.Hour); !cutoff.Equal(want) {
		t.Fatalf("cutoff = %v, want %v", cutoff, want)
	}
}

// Contact-form leads were kept forever, and erasure keyed on a profile never
// reaches them; they now age out after a year unless configured otherwise.
func TestContactLeadsAgeOut(t *testing.T) {
	leads := targetNamed(t, "company_contact_leads")
	if leads.Window != defaultContactLeadDays*24*time.Hour || leads.Where != "created_at < $1" {
		t.Fatalf("lead target = %+v", leads)
	}
	t.Setenv("CONTACT_LEAD_RETENTION_DAYS", "7")
	if got := targetNamed(t, "company_contact_leads").Window; got != defaultContactLeadDays*24*time.Hour {
		t.Fatalf("out-of-range lead window = %v, want the default", got)
	}
	t.Setenv("CONTACT_LEAD_RETENTION_DAYS", "730")
	if got := targetNamed(t, "company_contact_leads").Window; got != 730*24*time.Hour {
		t.Fatalf("configured lead window = %v", got)
	}
}

// The Jobs module's retention rules are swept only when Jobs is compiled in
// (linear-job/privacy tests the rules themselves), and a rule that could reach
// outside the Jobs schema or is not bounded by the cutoff is never run.
func TestJobsRetentionComesFromTheJobsPlan(t *testing.T) {
	restore := jobcontract.SwapPrivacyPlanForTest(nil)
	t.Cleanup(func() { restore() })
	for _, target := range Targets(stubGuestPurge) {
		if strings.HasPrefix(target.Table, jobcontract.JobsSchema+".") {
			t.Fatalf("without Jobs, retention still sweeps %s", target.Table)
		}
	}

	restore()
	restore = jobcontract.SwapPrivacyPlanForTest(&jobcontract.PrivacyPlan{Retention: []jobcontract.RetentionRule{
		{Name: "jobs_cache", Table: "linear_job.cache", Where: "created_at < $1", Window: 14 * 24 * time.Hour},
		{Name: "outside", Table: "public.profiles", Where: "created_at < $1", Window: time.Hour},
		{Name: "injected", Table: "linear_job.cache; drop table x", Where: "created_at < $1", Window: time.Hour},
		{Name: "unbounded", Table: "linear_job.cache", Where: "true", Window: time.Hour},
		{Name: "no_window", Table: "linear_job.cache", Where: "created_at < $1"},
	}})
	got := targetNamed(t, "jobs_cache")
	if got.Table != "linear_job.cache" || got.Where != "created_at < $1" || got.Window != 14*24*time.Hour {
		t.Fatalf("Jobs target = %+v", got)
	}
	for _, target := range Targets(stubGuestPurge) {
		switch target.Name {
		case "outside", "injected", "unbounded", "no_window":
			t.Fatalf("invalid Jobs rule %q became a target: %+v", target.Name, target)
		}
	}
}

// Cached résumé AI output carries a 14-day expires_at stamped at write time
// (expires_at = created_at + 14 days), so a row older than that window is one
// the cache would never serve again.
func TestResumeAICacheAgesOutWithItsTTL(t *testing.T) {
	if _, ok := jobcontract.RegisteredPrivacyPlan(); !ok {
		t.Skip("Jobs is not compiled into this test binary (-tags jobs_embedded)")
	}
	cache := targetNamed(t, "resume_ai_cache")
	if cache.Table != "linear_job.resume_ai_cache" || cache.Where != "created_at < $1" || cache.Window != 14*24*time.Hour {
		t.Fatalf("resume AI cache target = %+v", cache)
	}
}

// A Study Canvas version is promised readable for problemcanvas.VersionRetentionDays;
// the sweeper must not delete it sooner.
func TestProblemCanvasVersionsOutliveTheirReadWindow(t *testing.T) {
	versions := targetNamed(t, "problem_canvas_versions")
	if want := time.Duration(problemcanvas.VersionRetentionDays) * 24 * time.Hour; versions.Window != want {
		t.Fatalf("problem canvas version window = %v, want %v", versions.Window, want)
	}
}

// The guest purge skips a guest it cannot erase, so a batch short of the limit
// does not mean the queue is empty; only a batch that purged nobody ends the pass.
func TestAShortGuestBatchDoesNotEndThePass(t *testing.T) {
	f := fake()
	f.batches[guestTargetName] = []int64{guestBatchSize, 4, guestBatchSize, 0, guestBatchSize}
	removed := newSweeper(f, time.Now()).Pass(context.Background())
	if removed[guestTargetName] != 2*guestBatchSize+4 || f.calls[guestTargetName] != 4 {
		t.Fatalf("removed=%v calls=%v", removed, f.calls)
	}
}

// Guests were capped at 50 batches of 10 a pass whatever the backlog; the cap
// is now GUEST_PURGE_MAX_PER_PASS, and a bad value keeps the default.
func TestGuestPurgeCapIsConfigurable(t *testing.T) {
	for _, c := range []struct {
		env  string
		want int
	}{
		{"", maxBatchesPerPass},
		{"25", 3},
		{"5000", 500},
		{"5", maxBatchesPerPass},
		{"lots", maxBatchesPerPass},
	} {
		t.Setenv("GUEST_PURGE_MAX_PER_PASS", c.env)
		if got := targetNamed(t, guestTargetName).maxBatches(); got != c.want {
			t.Errorf("GUEST_PURGE_MAX_PER_PASS=%q: %d batches a pass, want %d", c.env, got, c.want)
		}
	}
	t.Setenv("GUEST_PURGE_MAX_PER_PASS", "30")
	f := fake()
	seq := make([]int64, 10)
	for i := range seq {
		seq[i] = guestBatchSize
	}
	f.batches[guestTargetName] = seq
	newSweeper(f, time.Now()).Pass(context.Background())
	if f.calls[guestTargetName] != 3 {
		t.Fatalf("guest batches in one pass = %d, want 3", f.calls[guestTargetName])
	}
}

type recordedAlert struct{ key, severity, title, message string }

type fakeAlerter struct{ alerts []recordedAlert }

func (a *fakeAlerter) Alert(_ context.Context, key, severity, title, message string) {
	a.alerts = append(a.alerts, recordedAlert{key, severity, title, message})
}

// A backlog the purge never catches up on used to be invisible. A target that
// stops at its cap every pass for a day pages once, and an empty pass resets it.
func TestABacklogThatOutgrowsTheCapPages(t *testing.T) {
	alerts := &fakeAlerter{}
	f := fake()
	s := newSweeper(f, time.Now())
	s.alert = alerts
	full := func() {
		seq := make([]int64, maxBatchesPerPass)
		for i := range seq {
			seq[i] = guestBatchSize
		}
		f.batches[guestTargetName] = seq
	}
	for pass := 1; pass < backlogAlertPasses; pass++ {
		full()
		s.Pass(context.Background())
	}
	if len(alerts.alerts) != 0 {
		t.Fatalf("paged after %d capped passes: %+v", backlogAlertPasses-1, alerts.alerts)
	}
	full()
	s.Pass(context.Background())
	if len(alerts.alerts) != 1 {
		t.Fatalf("alerts after %d capped passes = %+v, want one", backlogAlertPasses, alerts.alerts)
	}
	got := alerts.alerts[0]
	if got.key != "retention.backlog."+guestTargetName || got.severity != "warning" ||
		!strings.Contains(got.message, "GUEST_PURGE_MAX_PER_PASS") {
		t.Fatalf("alert = %+v", got)
	}
	s.Pass(context.Background())
	for pass := 1; pass < backlogAlertPasses; pass++ {
		full()
		s.Pass(context.Background())
	}
	if len(alerts.alerts) != 1 {
		t.Fatalf("a pass that caught up did not reset the count: %+v", alerts.alerts)
	}
}

// stubGuestPurge stands in for the identity domain's guest erasure.
func stubGuestPurge(context.Context, *database.DB, time.Time, int) (int64, error) { return 0, nil }

func TestMCPWindowsHaveSafeDefaults(t *testing.T) {
	const day = 24 * time.Hour
	t.Setenv("MCP_AUDIT_RETENTION_DAYS", "")
	t.Setenv("MCP_CLIENT_RETENTION_DAYS", "1")
	if got := MCPAuditTarget(nil).Window; got != 90*day {
		t.Errorf("audit window = %v, want 90 days", got)
	}
	if got := MCPClientTarget(nil).Window; got != 180*day {
		t.Errorf("client window below the minimum = %v, want the 180-day default", got)
	}
	t.Setenv("MCP_AUDIT_RETENTION_DAYS", "14")
	if got := MCPAuditTarget(nil).Window; got != 14*day {
		t.Errorf("audit window = %v, want the configured 14 days", got)
	}
}

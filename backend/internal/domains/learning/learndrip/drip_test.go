package learndrip

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"
)

func TestDripCopyNamesInterviewPracticeAndTheSKUs(t *testing.T) {
	t.Parallel()
	title, message, path, action := dripCopy("recall", " Ada ", false)
	if title != "Your next interview practice session" {
		t.Fatalf("recall title = %q", title)
	}
	if !strings.Contains(message, "Hi Ada,") {
		t.Fatalf("recall greeting missing: %q", message)
	}
	if !strings.Contains(message, "interviewer") ||
		path != "/learn/memory/rooms?utm_source=email&utm_medium=email&utm_campaign=email_drip" ||
		action != "Explore practice problems" {
		t.Fatalf("recall copy = %q %q %q", message, path, action)
	}

	title, message, path, action = dripCopy("timeline", "", false)
	if title != "Keep your progress through your interview window" {
		t.Fatalf("timeline title = %q", title)
	}
	if strings.HasPrefix(message, "Hi ") {
		t.Fatalf("blank name produced a greeting: %q", message)
	}
	// The playbook forbids a hard-coded amount: the catalog on /pricing is the
	// only price, and the token economy is gone (migration 270).
	for _, forbidden := range []string{"$", "trial", "token", "unlimited", "a few times a day"} {
		if strings.Contains(message, forbidden) {
			t.Errorf("timeline quotes %q: %q", forbidden, message)
		}
	}
	for _, want := range []string{"Free account saves practice", "browser-local JavaScript", "hosted runs", "Pricing"} {
		if !strings.Contains(message, want) {
			t.Errorf("timeline missing %q: %q", want, message)
		}
	}
	if path != "/pricing?utm_source=email&utm_medium=email&utm_campaign=email_drip" ||
		action != "Compare Free and Pro" {
		t.Fatalf("timeline cta = %q %q", path, action)
	}
}

func TestYearOfferCopySelectsTheYearSKU(t *testing.T) {
	t.Parallel()
	title, message, path, action := yearOfferCopy(dripRecipient{DisplayName: "Ada"})
	if title != "A yearly option for Weekly Pro" {
		t.Fatalf("title = %q", title)
	}
	for _, want := range []string{"Weekly Pro", "Hi Ada,", "same hosted run and debug allowances", "Pricing"} {
		if !strings.Contains(message, want) {
			t.Errorf("year offer missing %q: %q", want, message)
		}
	}
	if strings.Contains(message, "$") {
		t.Errorf("year offer quotes a hard-coded amount: %q", message)
	}
	if !strings.Contains(path, "offer=year") || !strings.Contains(path, "utm_campaign=email_drip") {
		t.Fatalf("path = %q", path)
	}
	if action != "See the yearly plan" {
		t.Fatalf("action = %q", action)
	}
}

// The delay after the first failure outlasts the next tick, so a failed row sits
// out a whole page before it is tried again; it doubles from there and stops
// growing at the cap, so a provider outage is waited out rather than hammered.
func TestRetryDelayDoublesFromTwoTicksAndCaps(t *testing.T) {
	t.Parallel()
	want := []time.Duration{
		30 * time.Minute, time.Hour, 2 * time.Hour, 4 * time.Hour,
		maxRetryDelay, maxRetryDelay, maxRetryDelay,
	}
	for i, delay := range want {
		if got := retryDelay(i + 1); got != delay {
			t.Errorf("retryDelay(%d) = %v, want %v", i+1, got, delay)
		}
	}
	if first := retryDelay(1); first <= dripTick {
		t.Errorf("retryDelay(1) = %v, want longer than the %v tick so the next page moves on", first, dripTick)
	}
	if got := retryDelay(0); got != retryDelay(1) {
		t.Errorf("retryDelay(0) = %v, want the first delay", got)
	}
	if got := retryDelay(10_000); got != maxRetryDelay {
		t.Errorf("retryDelay(10000) = %v, want the cap", got)
	}
}

// A page is the oldest due rows, so a failed recipient has to drop out of it
// until its delay has passed, and for good once the attempts are spent.
func TestFailureBookHoldsBackingOffAndGivenUpRecipients(t *testing.T) {
	t.Parallel()
	var book failureBook
	now := time.Date(2026, 10, 1, 12, 0, 0, 0, time.UTC)

	if held := book.held("recall", now); held == nil || len(held) != 0 {
		t.Fatalf("held on an empty book = %#v, want a non-nil empty slice (a NULL array excludes every row)", held)
	}
	if attempts, givenUp := book.failed("recall", "profile-a", now); attempts != 1 || givenUp {
		t.Fatalf("first failure = (%d, %v)", attempts, givenUp)
	}
	if held := book.held("recall", now); len(held) != 1 || held[0] != "profile-a" {
		t.Fatalf("held right after a failure = %v, want profile-a", held)
	}
	// Another step's page is not affected by this step's failure.
	if held := book.held("timeline", now); len(held) != 0 {
		t.Fatalf("a recall failure held back the timeline page: %v", held)
	}
	if held := book.held("recall", now.Add(retryDelay(1))); len(held) != 0 {
		t.Fatalf("held after the delay = %v, want none: the retry is due", held)
	}

	var spent failureBook
	for i := 1; i <= maxSendAttempts; i++ {
		attempts, givenUp := spent.failed("recall", "profile-b", now)
		if attempts != i || givenUp != (i == maxSendAttempts) {
			t.Fatalf("failure %d = (%d, %v)", i, attempts, givenUp)
		}
	}
	if held := spent.held("recall", now.Add(24*365*time.Hour)); len(held) != 1 {
		t.Fatalf("a recipient past the cap is held %v a year later, want held for good", held)
	}
	spent.delivered("recall", "profile-b")
	if held := spent.held("recall", now); len(held) != 0 {
		t.Fatalf("a delivered recipient is still held: %v", held)
	}
}

// The later steps speak to what the learner did, never to a price or a number
// for the allowance, both of which are catalog rows.
func TestLaterDripStepsBranchOnWhetherCodeRan(t *testing.T) {
	t.Parallel()
	for _, step := range []string{"day7", "day14"} {
		for _, ranCode := range []bool{false, true} {
			title, message, path, action := dripCopy(step, "Ada", ranCode)
			if title == "" || !strings.Contains(message, "Hi Ada,") || path == "" || action == "" {
				t.Fatalf("%s ran=%v copy incomplete: %q %q %q %q", step, ranCode, title, message, path, action)
			}
			for _, forbidden := range []string{"$", "token", "trial"} {
				if strings.Contains(message, forbidden) {
					t.Errorf("%s ran=%v quotes %q: %q", step, ranCode, forbidden, message)
				}
			}
			if ranCode && !strings.Contains(path, "/pricing") {
				t.Errorf("%s for a runner should point at Pricing, got %q", step, path)
			}
			if !ranCode && strings.Contains(path, "/pricing") {
				t.Errorf("%s for a non-runner should invite a run, not sell: %q", step, path)
			}
			if !strings.Contains(path, "utm_campaign=email_drip") {
				t.Errorf("%s path lacks the campaign: %q", step, path)
			}
		}
	}
	if _, _, _, _ = dripCopy("recall", "", false); false {
		t.Fatal("unreachable")
	}
}

func TestDripCopyDoesNotAssumeRoomOrRunHistory(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		step      string
		ranCode   bool
		forbidden string
	}{
		{"recall", false, "pattern you walked"},
		{"day7", false, "room you walked"},
		{"day7", true, "for a week"},
		{"day14", true, "patterns you walked"},
	} {
		_, message, _, _ := dripCopy(tc.step, "", tc.ranCode)
		if strings.Contains(message, tc.forbidden) {
			t.Errorf("%s ran=%v assumes unrecorded activity: %q", tc.step, tc.ranCode, message)
		}
	}
	_, message, _, _ := yearOfferCopy(dripRecipient{})
	if strings.Contains(message, "got you through") {
		t.Errorf("year offer assumes the subscriber has used Weekly Pro: %q", message)
	}
}

func TestWinbackAndAllowanceCopyNameNoAmount(t *testing.T) {
	t.Parallel()
	rec := dripRecipient{DisplayName: "Ada", RanCode: true}
	for name, copyFor := range map[string]func(dripRecipient) (string, string, string, string){
		"winback":      winbackCopy,
		"quota":        quotaExhaustedCopy,
		"cancel_offer": cancelOfferCopy,
	} {
		title, message, path, action := copyFor(rec)
		if title == "" || !strings.Contains(message, "Hi Ada,") || action == "" {
			t.Fatalf("%s copy incomplete: %q %q %q", name, title, message, action)
		}
		if strings.Contains(message, "$") || strings.Contains(message, "token") || strings.Contains(message, "without a daily limit") {
			t.Errorf("%s quotes an amount or the retired wallet: %q", name, message)
		}
		if !strings.Contains(path, "utm_campaign=email_drip") {
			t.Errorf("%s path lacks the campaign: %q", name, path)
		}
	}
	if _, _, path, _ := quotaExhaustedCopy(rec); !strings.Contains(path, "/pricing") {
		t.Errorf("allowance note should point at Pricing, got %q", path)
	}
	if _, _, path, _ := winbackCopy(rec); strings.Contains(path, "/pricing") {
		t.Errorf("win-back should bring the learner back to a room, not sell: %q", path)
	}
	if _, message, _, _ := winbackCopy(rec); strings.Contains(message, "last walk") || strings.Contains(message, "you encoded") {
		t.Errorf("inactivity copy assumes room history from activity alone: %q", message)
	}
	if _, message, _, _ := cancelOfferCopy(rec); strings.Contains(message, "Everything you saved") || strings.Contains(message, "rooms you walked") || strings.Contains(message, "a week ago") {
		t.Errorf("cancellation copy assumes specific saved work: %q", message)
	}
}

func TestUnknownDripStepIsRefused(t *testing.T) {
	t.Parallel()
	w := &Worker{}
	if err := w.sendStep(context.Background(), "day99"); err == nil {
		t.Fatal("an unknown step must not run a query")
	}
}

func TestNotMailedTodayIncludesWinbackOffer(t *testing.T) {
	t.Parallel()
	src, err := os.ReadFile("ownership_deps.go")
	if err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{
		"public.learning_lifecycle_mail",
		"public.learning_winback_offer",
	} {
		if !strings.Contains(string(src), table) {
			t.Errorf("mailedTodaySet is missing %s", table)
		}
	}
}

// The step grace keeps the day-two recall open past the day-four timeline, so
// both used to go out in one pass. Every calendar step takes the daily cap, and
// the recall is left out once the timeline is due or sent.
func TestEveryCalendarStepTakesTheDailyCap(t *testing.T) {
	t.Parallel()
	for step, cols := range dripStepColumns {
		if !cols.capped {
			t.Errorf("step %q is exempt from the one-mail-per-day cap", step)
		}
	}
	recall := dripStepColumns["recall"].supersededSQL
	for _, want := range []string{"d.timeline_due_at > $1", "d.timeline_sent_at is null"} {
		if !strings.Contains(recall, want) {
			t.Errorf("recall is not left out once the timeline is due or sent; missing %q in:\n%s", want, recall)
		}
	}
}

// Regression test (F009): winback and cancel-offer queries drive from grouped /
// DISTINCT ON CTEs without lateral profile scans or redundant subqueries.
func TestLifecycleQueriesAvoidLateralAndRedundantSubqueries(t *testing.T) {
	t.Parallel()
	wbBytes, err := os.ReadFile("../learning/ownership_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	wbAll := strings.ToLower(string(wbBytes))
	start := strings.Index(wbAll, "func listquietactivityprofiles")
	end := strings.Index(wbAll, "func rancodeprofileids")
	if start < 0 || end <= start {
		t.Fatal("ListQuietActivityProfiles not found in learning/ownership_ports.go")
	}
	wb := wbAll[start:end]
	if strings.Contains(wb, "join lateral") || strings.Contains(wb, "d2") {
		t.Fatalf("ListQuietActivityProfiles contains lateral or redundant d2 subquery:\n%s", wb)
	}
	for _, want := range []string{"group by d.profile_id", "having max(d.day) <="} {
		if !strings.Contains(wb, want) {
			t.Errorf("ListQuietActivityProfiles missing %q", want)
		}
	}

	coBytes, err := os.ReadFile("../../commerce/billing/ownership_learning_port.go")
	if err != nil {
		t.Fatal(err)
	}
	coAll := strings.ToLower(string(coBytes))
	coStart := strings.Index(coAll, "func listcanceledproprofiles")
	coEnd := strings.Index(coAll, "func mlaccountbillingsignals")
	if coStart < 0 || coEnd <= coStart {
		t.Fatal("ListCanceledProProfiles not found in commerce/billing/ownership_learning_port.go")
	}
	co := coAll[coStart:coEnd]
	if strings.Contains(co, "join lateral") || strings.Contains(co, "e2") {
		t.Fatalf("ListCanceledProProfiles still contains lateral or redundant e2 subquery:\n%s", co)
	}
	if !strings.Contains(co, "select distinct on (e.profile_id)") {
		t.Errorf("ListCanceledProProfiles missing DISTINCT ON (e.profile_id):\n%s", co)
	}
}

func TestFailureBookPartitionsAndBoundsEntries(t *testing.T) {
	t.Parallel()
	var book failureBook
	now := time.Unix(1_700_000_000, 0)
	book.failed("recall", "u1", now)
	book.failed("winback", "u2", now)
	if got := book.held("recall", now); len(got) != 1 || got[0] != "u1" {
		t.Fatalf("recall held = %v, want [u1]", got)
	}
	book.delivered("recall", "u1")
	if got := book.held("recall", now); len(got) != 0 {
		t.Fatalf("recall held after delivered = %v, want empty", got)
	}
	if book.total != 1 {
		t.Fatalf("total = %d, want 1", book.total)
	}
	for i := range maxFailureBookEntries + 5 {
		book.failed("recall", strings.Repeat("a", 1)+string(rune('0'+i%10))+"-"+time.Duration(i).String(), now.Add(time.Duration(i)*time.Second))
	}
	if book.total > maxFailureBookEntries {
		t.Fatalf("failureBook grew past cap: total=%d max=%d", book.total, maxFailureBookEntries)
	}
}

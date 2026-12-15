package reminders

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/padml"
)

type stubPadCall struct {
	module      string
	payload     map[string]any
	hasDeadline bool
}

// stubDigestPad stands in for *padml.Client: a fixed answer or error per module.
type stubDigestPad struct {
	available bool
	answers   map[string]string
	errs      map[string]error
	calls     []stubPadCall
}

func newStubDigestPad() *stubDigestPad {
	return &stubDigestPad{available: true, answers: map[string]string{}, errs: map[string]error{}}
}

func (s *stubDigestPad) Available() bool { return s.available }

func (s *stubDigestPad) PredictRaw(ctx context.Context, module string, payload any) (json.RawMessage, error) {
	_, hasDeadline := ctx.Deadline()
	body, _ := payload.(map[string]any)
	s.calls = append(s.calls, stubPadCall{module: module, payload: body, hasDeadline: hasDeadline})
	if err := s.errs[module]; err != nil {
		return nil, err
	}
	answer, ok := s.answers[module]
	if !ok {
		return nil, &padml.StatusError{Path: module, Status: http.StatusConflict}
	}
	return json.RawMessage(answer), nil
}

func (s *stubDigestPad) callsTo(module string) int {
	n := 0
	for _, call := range s.calls {
		if call.module == module {
			n++
		}
	}
	return n
}

func (s *stubDigestPad) studyHour(hour int, confidence float64) {
	s.answers[moduleStudyTime] = fmt.Sprintf(
		`{"top_slots":[],"reminder_hour_local":%d,"confidence":%g}`, hour, confidence)
}

type fakeDigestEvidence struct {
	stamps     []string
	studyReads int
	err        error
}

func (e *fakeDigestEvidence) MLStudyTimestamps(context.Context, string, int) ([]string, error) {
	e.studyReads++
	return e.stamps, e.err
}

func digestEvidence() *fakeDigestEvidence {
	return &fakeDigestEvidence{
		stamps: []string{"2026-08-01T11:05:00Z", "2026-08-02T11:20:00Z", "2026-08-03T11:40:00Z"},
	}
}

// at is a UTC clock time on digestNow's day (a Wednesday).
func at(hour, minute int) time.Time {
	return time.Date(2026, time.August, 5, hour, minute, 0, 0, time.UTC)
}

func runDigestAt(t *testing.T, store reviewDigestStore, advisor *reviewDigestAdvisor, when time.Time) {
	t.Helper()
	runReviewDigestPassWith(t.Context(), store, testDigestConfig(), func() time.Time { return when }, advisor)
}

func TestReviewDigestMLWithoutPadKeepsTheDefaultSchedule(t *testing.T) {
	for name, advisor := range map[string]func(*stubDigestPad, *fakeDigestEvidence) *reviewDigestAdvisor{
		"no advisor": func(*stubDigestPad, *fakeDigestEvidence) *reviewDigestAdvisor { return nil },
		"nil pad": func(_ *stubDigestPad, e *fakeDigestEvidence) *reviewDigestAdvisor {
			return newReviewDigestAdvisor(nil, e)
		},
		"nil evidence": func(p *stubDigestPad, _ *fakeDigestEvidence) *reviewDigestAdvisor {
			return newReviewDigestAdvisor(p, nil)
		},
		"pad unavailable": func(p *stubDigestPad, e *fakeDigestEvidence) *reviewDigestAdvisor {
			p.available = false
			return newReviewDigestAdvisor(p, e)
		},
	} {
		pad, evidence := newStubDigestPad(), digestEvidence()
		pad.studyHour(11, 0.9)
		store := newFakeReviewDigestStore(optedInDaily("due"), optedInDaily("streak"))
		store.signal = reviewSignal{DueCount: 2, TrackedCount: 5, StreakThroughYesterday: 4}

		runDigestAt(t, store, advisor(pad, evidence), at(9, 0))

		if len(store.enqueued) != 2 {
			t.Fatalf("%s: enqueued %d at the window's first tick, want 2", name, len(store.enqueued))
		}
		if len(pad.calls) != 0 || evidence.studyReads != 0 {
			t.Fatalf("%s: pad calls=%d evidence reads=%d, want none",
				name, len(pad.calls), evidence.studyReads)
		}
	}

	// The worker method is nil-safe and a nil source leaves no advisor.
	var nilWorker *ReviewDigestWorker
	nilWorker.ConfigureStudyTime(newStubDigestPad(), digestEvidence())
	w := &ReviewDigestWorker{}
	w.ConfigureStudyTime(nil, nil)
	if w.ml != nil {
		t.Fatal("ConfigureStudyTime(nil, nil) attached an advisor")
	}
}

func TestReviewDigestMLHoldsTheDigestUntilTheStudyHourInsideTheWindow(t *testing.T) {
	pad, evidence := newStubDigestPad(), digestEvidence()
	pad.studyHour(11, 0.9)
	advisor := newReviewDigestAdvisor(pad, evidence)
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}

	runDigestAt(t, store, advisor, at(9, 0))
	if len(store.enqueued) != 0 || len(store.records) != 0 {
		t.Fatalf("09:00 held digest wrote enqueued=%+v records=%+v", store.enqueued, store.records)
	}
	signalsAfterFirst := store.signals

	for _, tick := range []time.Time{at(9, 15), at(10, 0), at(10, 45)} {
		runDigestAt(t, store, advisor, tick)
	}
	if len(store.enqueued) != 0 || len(store.records) != 0 {
		t.Fatalf("sent before the study hour: enqueued=%+v", store.enqueued)
	}
	if store.signals != signalsAfterFirst {
		t.Fatalf("held ticks re-ran the Signal query: %d -> %d", signalsAfterFirst, store.signals)
	}

	runDigestAt(t, store, advisor, at(11, 0))
	runDigestAt(t, store, advisor, at(11, 15))
	if len(store.enqueued) != 1 || store.records[0].Reason != reasonReviewsDue {
		t.Fatalf("at the study hour enqueued=%+v records=%+v", store.enqueued, store.records)
	}
	if got := pad.callsTo(moduleStudyTime); got != 1 {
		t.Fatalf("study_time called %d times across the day's ticks, want 1", got)
	}
	call := pad.calls[0]
	if !call.hasDeadline {
		t.Fatal("study_time call carried no soft budget")
	}
	if offset := call.payload["tz_offset_minutes"]; offset != 0 {
		t.Fatalf("UTC learner tz_offset_minutes = %v, want 0", offset)
	}
	if stamps, _ := call.payload["timestamps"].([]string); len(stamps) != len(evidence.stamps) {
		t.Fatalf("timestamps payload = %v, want the gateway loader's", call.payload["timestamps"])
	}
}

func TestReviewDigestMLSendsTheLearnersOffsetToStudyTime(t *testing.T) {
	pad, evidence := newStubDigestPad(), digestEvidence()
	pad.studyHour(10, 0.9)
	store := newFakeReviewDigestStore(reminderSettings{
		ProfileID: "profile-ny", OptedIn: true, Cadence: "daily", Timezone: "America/New_York",
	})
	store.signal = reviewSignal{DueCount: 1, TrackedCount: 1}

	// 13:00 UTC is 09:00 EDT.
	runDigestAt(t, store, newReviewDigestAdvisor(pad, evidence), at(13, 0))

	if len(pad.calls) != 1 || pad.calls[0].payload["tz_offset_minutes"] != -240 {
		t.Fatalf("calls = %+v, want one study_time call with tz_offset_minutes -240", pad.calls)
	}
	if len(store.enqueued) != 0 {
		t.Fatal("a 10:00 study hour did not hold the 09:00 digest")
	}
}

func TestReviewDigestMLClampsTheStudyHourIntoTheWindow(t *testing.T) {
	cfg := testDigestConfig()
	for _, tc := range []struct {
		name   string
		hour   int
		quietS string
		quietE string
		want   int
	}{
		{name: "before the window keeps the first tick", hour: 6, want: -1},
		{name: "the window's first hour is no shift", hour: 9, want: -1},
		{name: "inside the window", hour: 10, want: 10},
		{name: "the window's last hour", hour: 11, want: 11},
		{name: "evening clamps to the last hour", hour: 21, want: 11},
		{name: "out of range", hour: 24, want: -1},
		{name: "quiet hours cover the hour", hour: 11, quietS: "10:30", quietE: "11:30", want: -1},
		{name: "quiet hours touch one minute", hour: 10, quietS: "10:59", quietE: "22:00", want: -1},
		{name: "overnight quiet hours elsewhere", hour: 11, quietS: "22:00", quietE: "07:00", want: 11},
		{name: "quiet hours end exactly at the hour", hour: 11, quietS: "06:00", quietE: "11:00", want: 11},
		{name: "half-set quiet hours are unreadable", hour: 11, quietS: "22:00", want: -1},
		{name: "malformed quiet hours are unreadable", hour: 11, quietS: "late", quietE: "07:00", want: -1},
	} {
		recipient := optedInDaily("p")
		recipient.QuietHoursStart, recipient.QuietHoursEnd = tc.quietS, tc.quietE
		if got := studyHourTarget(tc.hour, recipient, cfg); got != tc.want {
			t.Errorf("%s: studyHourTarget(%d) = %d, want %d", tc.name, tc.hour, got, tc.want)
		}
	}
}

func TestReviewDigestMLKeepsTheDefaultScheduleWhenTheAnswerIsWeak(t *testing.T) {
	for name, setup := range map[string]func(*stubDigestPad, *fakeDigestEvidence){
		"low confidence":   func(p *stubDigestPad, _ *fakeDigestEvidence) { p.studyHour(11, 0.2) },
		"early hour":       func(p *stubDigestPad, _ *fakeDigestEvidence) { p.studyHour(7, 0.9) },
		"no evidence":      func(p *stubDigestPad, e *fakeDigestEvidence) { p.studyHour(11, 0.9); e.stamps = nil },
		"malformed answer": func(p *stubDigestPad, _ *fakeDigestEvidence) { p.answers[moduleStudyTime] = `{"confidence":0.9}` },
		"rejected input": func(p *stubDigestPad, _ *fakeDigestEvidence) {
			p.errs[moduleStudyTime] = &padml.StatusError{Path: moduleStudyTime, Status: http.StatusUnprocessableEntity}
		},
		"not promoted": func(p *stubDigestPad, _ *fakeDigestEvidence) {
			p.errs[moduleStudyTime] = &padml.StatusError{Path: moduleStudyTime, Status: http.StatusConflict}
		},
		"overloaded":      func(p *stubDigestPad, _ *fakeDigestEvidence) { p.errs[moduleStudyTime] = padml.ErrOverloaded },
		"timed out":       func(p *stubDigestPad, _ *fakeDigestEvidence) { p.errs[moduleStudyTime] = context.DeadlineExceeded },
		"evidence failed": func(p *stubDigestPad, e *fakeDigestEvidence) { p.studyHour(11, 0.9); e.err = fmt.Errorf("db down") },
	} {
		pad, evidence := newStubDigestPad(), digestEvidence()
		setup(pad, evidence)
		store := newFakeReviewDigestStore(optedInDaily("profile-1"))
		store.signal = reviewSignal{DueCount: 3, TrackedCount: 12}

		runDigestAt(t, store, newReviewDigestAdvisor(pad, evidence), at(9, 0))

		if len(store.enqueued) != 1 {
			t.Fatalf("%s: enqueued %d at the first tick, want the default 1", name, len(store.enqueued))
		}
	}
}

func TestReviewDigestMLNeverCallsForALearnerWhoIsNotMailed(t *testing.T) {
	recent := at(7, 0)
	cases := map[string]struct {
		recipient reminderSettings
		signal    reviewSignal
		when      time.Time
	}{
		"opted out": {
			recipient: reminderSettings{ProfileID: "p", OptedIn: false, Cadence: "daily", Timezone: "UTC"},
			signal:    reviewSignal{DueCount: 3, TrackedCount: 3},
			when:      at(9, 0),
		},
		"outside the window": {
			recipient: optedInDaily("p"),
			signal:    reviewSignal{DueCount: 3, TrackedCount: 3},
			when:      at(3, 0),
		},
		"weekly on a Wednesday": {
			recipient: reminderSettings{ProfileID: "p", OptedIn: true, Cadence: "weekly", Timezone: "UTC"},
			signal:    reviewSignal{DueCount: 3, TrackedCount: 3},
			when:      at(9, 0),
		},
		"nothing to say": {
			recipient: optedInDaily("p"),
			signal:    reviewSignal{TrackedCount: 3, LastActivityAt: &recent},
			when:      at(9, 0),
		},
	}
	for name, tc := range cases {
		pad, evidence := newStubDigestPad(), digestEvidence()
		pad.studyHour(11, 0.9)
		store := newFakeReviewDigestStore(tc.recipient)
		store.signal = tc.signal

		runDigestAt(t, store, newReviewDigestAdvisor(pad, evidence), tc.when)

		if len(store.enqueued) != 0 || len(pad.calls) != 0 || evidence.studyReads != 0 {
			t.Fatalf("%s: enqueued=%d padCalls=%d evidenceReads=%d, want none",
				name, len(store.enqueued), len(pad.calls), evidence.studyReads)
		}
	}

	// A day already decided (another replica, an earlier tick) costs nothing.
	pad, evidence := newStubDigestPad(), digestEvidence()
	pad.studyHour(11, 0.9)
	store := newFakeReviewDigestStore(optedInDaily("p"))
	store.signal = reviewSignal{DueCount: 3, TrackedCount: 3}
	store.claimed["p|2026-08-05"] = true
	runDigestAt(t, store, newReviewDigestAdvisor(pad, evidence), at(9, 0))
	if len(pad.calls) != 0 || len(store.enqueued) != 0 {
		t.Fatalf("decided day: padCalls=%d enqueued=%d", len(pad.calls), len(store.enqueued))
	}
}

func TestReviewDigestStreakNudgeUsesOnlyStudyTime(t *testing.T) {
	pad, evidence := newStubDigestPad(), digestEvidence()
	pad.studyHour(11, 0.9)
	advisor := newReviewDigestAdvisor(pad, evidence)
	store := newFakeReviewDigestStore(optedInDaily("profile-1"))
	store.signal = reviewSignal{StreakThroughYesterday: 3}

	runDigestAt(t, store, advisor, at(9, 0))
	if len(store.enqueued) != 0 || len(store.records) != 0 {
		t.Fatalf("streak nudge did not wait for the study hour: enqueued=%+v records=%+v", store.enqueued, store.records)
	}
	runDigestAt(t, store, advisor, at(11, 0))
	runDigestAt(t, store, advisor, at(11, 15))
	if len(store.enqueued) != 1 || len(store.records) != 1 || store.records[0].Reason != reasonStreakAtRisk {
		t.Fatalf("expected one streak nudge and ledger row: enqueued=%+v records=%+v", store.enqueued, store.records)
	}
	if len(pad.calls) != 1 || pad.calls[0].module != moduleStudyTime || evidence.studyReads != 1 {
		t.Fatalf("expected one study_time call and timestamp read: calls=%+v reads=%d", pad.calls, evidence.studyReads)
	}
}

func TestReviewDigestMLBoundsPadCallsPerPass(t *testing.T) {
	recipients := make([]reminderSettings, 0, 30)
	for i := range 30 {
		recipients = append(recipients, optedInDaily(fmt.Sprintf("profile-%02d", i)))
	}

	t.Run("call cap", func(t *testing.T) {
		pad, evidence := newStubDigestPad(), digestEvidence()
		pad.studyHour(7, 0.9) // keeps the default schedule, so every learner sends
		advisor := newReviewDigestAdvisor(pad, evidence)
		advisor.maxCalls = 5
		store := newFakeReviewDigestStore(recipients...)
		store.signal = reviewSignal{DueCount: 1, TrackedCount: 1}

		runDigestAt(t, store, advisor, at(9, 0))

		if len(pad.calls) != 5 {
			t.Fatalf("pad calls = %d, want the cap of 5", len(pad.calls))
		}
		if len(store.enqueued) != len(recipients) {
			t.Fatalf("learners past the cap lost their digest: enqueued %d of %d",
				len(store.enqueued), len(recipients))
		}
	})

	t.Run("pass budget", func(t *testing.T) {
		pad, evidence := newStubDigestPad(), digestEvidence()
		pad.studyHour(7, 0.9)
		advisor := newReviewDigestAdvisor(pad, evidence)
		clock := at(9, 0)
		advisor.clock = func() time.Time { clock = clock.Add(1500 * time.Millisecond); return clock }
		advisor.passBudget = 5 * time.Second
		store := newFakeReviewDigestStore(recipients...)
		store.signal = reviewSignal{DueCount: 1, TrackedCount: 1}

		runDigestAt(t, store, advisor, at(9, 0))

		// Each learner's read+call is charged 1.5s on the fake clock: four fit
		// before 5s is spent.
		if len(pad.calls) != 4 {
			t.Fatalf("pad calls = %d under a 5s pass budget at 1.5s each, want 4", len(pad.calls))
		}
		if len(store.enqueued) != len(recipients) {
			t.Fatalf("enqueued %d of %d", len(store.enqueued), len(recipients))
		}
	})

	for name, err := range map[string]error{
		"overloaded":     padml.ErrOverloaded,
		"not configured": padml.ErrNotConfigured,
		"server error":   &padml.StatusError{Path: moduleStudyTime, Status: http.StatusBadGateway},
		"not promoted":   &padml.StatusError{Path: moduleStudyTime, Status: http.StatusConflict},
	} {
		t.Run("stops on "+name, func(t *testing.T) {
			pad, evidence := newStubDigestPad(), digestEvidence()
			pad.errs[moduleStudyTime] = err
			store := newFakeReviewDigestStore(recipients...)
			store.signal = reviewSignal{DueCount: 1, TrackedCount: 1}

			runDigestAt(t, store, newReviewDigestAdvisor(pad, evidence), at(9, 0))

			if len(pad.calls) != 1 {
				t.Fatalf("pad calls = %d after %s, want 1", len(pad.calls), name)
			}
			if len(store.enqueued) != len(recipients) {
				t.Fatalf("enqueued %d of %d", len(store.enqueued), len(recipients))
			}
		})
	}
}

// Across a whole day of 15-minute ticks timing advice never adds a mail, never
// send a learner's digest before the default schedule would, and never send
// outside the learner's local window.
func TestReviewDigestMLNeverAddsMailOrLeavesTheWindow(t *testing.T) {
	zones := []string{"UTC", "America/New_York", "Asia/Kolkata", "Pacific/Auckland", "Europe/Berlin"}
	recipients := make([]reminderSettings, 0, len(zones)*3)
	for i, zone := range zones {
		for j, quiet := range [][2]string{{"", ""}, {"10:00", "10:30"}, {"22:00", "07:00"}} {
			recipients = append(recipients, reminderSettings{
				ProfileID: fmt.Sprintf("p-%d-%d", i, j), OptedIn: true, Cadence: "daily",
				Timezone: zone, QuietHoursStart: quiet[0], QuietHoursEnd: quiet[1],
			})
		}
	}
	type sent struct {
		at   time.Time
		zone string
	}
	sweep := func(advisor *reviewDigestAdvisor) map[string]sent {
		store := newFakeReviewDigestStore(recipients...)
		store.signal = reviewSignal{DueCount: 2, TrackedCount: 2, StreakThroughYesterday: 5}
		out := map[string]sent{}
		start := time.Date(2026, time.August, 4, 12, 0, 0, 0, time.UTC)
		for tick := start; tick.Before(start.Add(36 * time.Hour)); tick = tick.Add(reviewDigestTick) {
			before := len(store.enqueued)
			runDigestAt(t, store, advisor, tick)
			for _, params := range store.enqueued[before:] {
				for _, r := range recipients {
					if r.ProfileID == params.ProfileID {
						if _, dup := out[params.ProfileID+params.DedupeKey]; dup {
							t.Fatalf("%s mailed twice for %s", params.ProfileID, params.DedupeKey)
						}
						out[params.ProfileID+params.DedupeKey] = sent{at: tick, zone: r.Timezone}
					}
				}
			}
		}
		return out
	}

	baseline := sweep(nil)
	pad, evidence := newStubDigestPad(), digestEvidence()
	pad.studyHour(20, 0.95)
	withML := sweep(newReviewDigestAdvisor(pad, evidence))

	if len(withML) > len(baseline) {
		t.Fatalf("timing advice added mail: %d sends vs %d", len(withML), len(baseline))
	}
	cfg := testDigestConfig()
	shifted := 0
	for key, got := range withML {
		base, ok := baseline[key]
		if !ok {
			t.Fatalf("%s sent only with timing advice", key)
		}
		if got.at.Before(base.at) {
			t.Fatalf("%s sent at %s, before the default %s", key, got.at, base.at)
		}
		loc, _ := time.LoadLocation(got.zone)
		local := got.at.In(loc)
		if local.Hour() < cfg.DeliveryHour || local.Hour() >= cfg.DeliveryHour+cfg.WindowHours {
			t.Fatalf("%s sent at local %s, outside the window", key, local)
		}
		if local.YearDay() != base.at.In(loc).YearDay() {
			t.Fatalf("%s moved to another local day: %s vs %s", key, local, base.at.In(loc))
		}
		if got.at.After(base.at) {
			shifted++
		}
	}
	if shifted == 0 {
		t.Fatal("no digest moved to the study hour")
	}
}

func TestReviewDigestMLLogsOneSummaryLinePerPass(t *testing.T) {
	var buf bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&buf, &slog.HandlerOptions{Level: slog.LevelDebug})))
	t.Cleanup(func() { slog.SetDefault(previous) })

	pad, evidence := newStubDigestPad(), digestEvidence()
	pad.studyHour(11, 0.9)
	recipients := []reminderSettings{optedInDaily("a"), optedInDaily("b"), optedInDaily("c")}
	store := newFakeReviewDigestStore(recipients...)
	store.signal = reviewSignal{StreakThroughYesterday: 3}
	advisor := newReviewDigestAdvisor(pad, evidence)

	runDigestAt(t, store, advisor, at(9, 0))
	runDigestAt(t, store, advisor, at(9, 15))

	lines := strings.Count(buf.String(), "review digest timing pass")
	if lines != 2 {
		t.Fatalf("summary lines = %d for two passes, want 2:\n%s", lines, buf.String())
	}
	if !strings.Contains(buf.String(), "padCalls=3") || !strings.Contains(buf.String(), "held=3") {
		t.Fatalf("first summary should report 3 calls and 3 holds:\n%s", buf.String())
	}
}

package server

import (
	"errors"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestReadinessVerdictNamesADatabaseAheadOfTheImage(t *testing.T) {
	verdict := readinessVerdict(app.ReadinessLifecycle{
		BuildSHA: "abc123", SeedsOK: true, FreePracticeOK: true, ERPOK: true,
		Migration: database.MigrationStatus{
			AppliedVersion: "321_problem_canvases", DatabaseVersion: "326_remove_selected_problem_illustrations",
			LatestVersion: "321_problem_canvases", AppliedCount: 321, TotalCount: 321, ChecksumTracking: true,
			Unexpected: []string{"322_a", "326_remove_selected_problem_illustrations"},
		},
	}, nil)
	for _, want := range []string{"image 321_problem_canvases", "database 326_remove_selected_problem_illustrations", "unknown to this image: 322_a"} {
		if !strings.Contains(verdict, want) {
			t.Fatalf("verdict %q does not mention %q", verdict, want)
		}
	}
}

func TestReadinessVerdictListsStaleSeedsAndErrors(t *testing.T) {
	verdict := readinessVerdict(app.ReadinessLifecycle{
		BuildSHA: "abc123", MigrationOK: true, FreePracticeOK: true, ERPOK: true,
		RequiredSeeds: map[string]app.RequiredSeedReadiness{
			"memory_rooms": {Current: false}, "content": {Current: true}, "achievements": {Current: false},
		},
	}, nil)
	if verdict != "required seeds not current: achievements memory_rooms" {
		t.Fatalf("verdict = %q", verdict)
	}
	erpDown := readinessVerdict(app.ReadinessLifecycle{
		BuildSHA: "abc123", MigrationOK: true, SeedsOK: true, FreePracticeOK: true,
		ERPRequired: true, ERPOK: false, ERPHealthError: "erp database pool unavailable",
	}, nil)
	if erpDown != "erp subsystem unhealthy: erp database pool unavailable" {
		t.Fatalf("erp down verdict = %q", erpDown)
	}
	if got := readinessVerdict(app.ReadinessLifecycle{}, errors.New("timeout")); !strings.Contains(got, "timeout") {
		t.Fatalf("error verdict = %q", got)
	}
	if got := readinessVerdict(app.ReadinessLifecycle{Current: true}, nil); got != "ready" {
		t.Fatalf("ready verdict = %q", got)
	}
}

func TestReadinessVerdictLogRecordsOnlyChanges(t *testing.T) {
	var log readinessVerdictLog
	got := []bool{
		log.record("ready"),                  // healthy boot: silent
		log.record("migrations not current"), // turned unhealthy: logged
		log.record("migrations not current"), // same verdict on the next probe: silent
		log.record("required seeds not current: content"),
		log.record("ready"), // recovered: logged
		log.record("ready"),
	}
	want := []bool{false, true, false, true, true, false}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("record #%d logged = %v, want %v (all: %v)", i, got[i], want[i], got)
		}
	}
}

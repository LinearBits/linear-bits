package learning

import (
	"os"
	"strings"
	"testing"
	"time"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

// Every "did the learner do this TODAY" predicate behind a grant must read a
// clock the server stamped on a piece of work. problem_progress.updated_at and
// review_schedule.updated_at are set to now() by the mirror upsert on EVERY
// sync (postgres/learning.sql.go), so a row that was solved months ago looks
// freshly touched the moment the client signs in. Reading either one as
// evidence-of-today mints XP for opening the app and completes the daily
// challenge for a problem the learner solved last year — the exact class of
// hole migration 136 exists to close, one table over.
//
// This is a source contract because the predicates are SQL: the fake store the
// handler tests drive cannot fail on the difference.
func TestNoGrantReadsAMirrorSyncClockAsEvidenceOfTodaysWork(t *testing.T) {
	for _, tc := range []struct {
		file   string
		banned []string
		want   []string
	}{
		{
			file: "rewards_repository.go",
			// review_schedule alias `s.updated_at >=` is bumped by every mirror
			// sync the same way problem_progress.updated_at is — both must stay
			// out of TodaySources. Match the SQL predicate, not the bare
			// "s.updated_at" substring (that also hits "progress.updated_at").
			banned: []string{
				"p.updated_at", "s.updated_at >=",
				// sum(review_schedule.reps) was the 100-new-cards forge path.
				"sum(least(s.reps",
			},
			want: []string{
				"p.run_passed and p.run_passed_at >= $2",
				// Generic attempt posts cannot preserve either server-owned key.
				"trusted_attempts as (",
				`a.detail ? 'fsrsGrade'`,
				`a.detail ? 'scheduler'`,
				// learn-review-100 must not read mirrored schedule reps, nor a
				// memory-house attempt on a card that was not due.
				"a.kind = 'learning_event'\n    and (a.detail ? 'fsrsGrade' or (a.detail ? 'scheduler' and not a.detail ? 'practice'))",
				// A timed mock grades passes made before it began.
				"and ar.checkpoint_id not like 'recall-dojo:%' and ar.checkpoint_id not like 'mock:%'",
				// Memory-house client grades must not mint problem_solved XP.
				"(exists (select 1 from public.problem_progress p\n     where p.profile_id = $1 and p.run_passed and p.run_passed_at >= $2)),",
			},
		},
		{
			file: "daily_repository.go",
			banned: []string{
				"p.updated_at", "p.mastered",
				"problem_submissions", "problem_attempts",
			},
			want: []string{
				"p.run_passed and p.run_passed_at >= $3",
				"p.problem_id = any($2::text[])",
				"r.catalog.ProblemActiveAliasIDs",
			},
		},
	} {
		t.Run(tc.file, func(t *testing.T) {
			body, err := os.ReadFile(tc.file)
			if err != nil {
				t.Fatal(err)
			}
			src := string(body)
			for _, banned := range tc.banned {
				if strings.Contains(src, banned) {
					t.Errorf("%s contains untrusted grant predicate %q", tc.file, banned)
				}
			}
			for _, want := range tc.want {
				if !strings.Contains(src, want) {
					t.Errorf("%s no longer contains the server-stamped predicate %q",
						tc.file, want)
				}
			}
		})
	}
}

func TestRewardEvidenceRejectsClientReportedWork(t *testing.T) {
	body, err := os.ReadFile("rewards_repository.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(body)
	for _, banned := range []string{
		"from public.problem_submissions s",
		"a.kind = 'recall' and a.correct",
		`{"typealong_run",`,
	} {
		if strings.Contains(src, banned) {
			t.Errorf("reward evidence contains client-reported predicate %q", banned)
		}
	}
	for _, required := range []string{
		"trusted_attempts as (",
		"publishedReads(evidence.reads, readingIDs, day)",
		"r.catalog.PublishedReadingIDsAll",
		"limit 2000",
	} {
		if !strings.Contains(src, required) {
			t.Errorf("reward evidence is missing trust gate %q", required)
		}
	}
	attemptReads := nearbySQLBlocks(src, "from public.problem_attempts a", 320)
	if len(attemptReads) == 0 {
		t.Fatal("reward evidence has no problem-attempt read")
	}
	for _, block := range attemptReads {
		if !strings.Contains(block, "a.kind = 'learning_event'") ||
			!strings.Contains(block, "a.detail ? 'fsrsGrade' or (a.detail ? 'scheduler' and not a.detail ? 'practice')") {
			t.Errorf("problem-attempt reward read lacks a server-evidence gate: %q", block)
		}
	}
	catBytes, err := os.ReadFile("../content/ownership_catalog_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	catIdx := strings.Index(string(catBytes), "func (r *Repository) PublishedReadingIDsAll")
	if catIdx < 0 {
		t.Fatal("PublishedReadingIDsAll not found in content/ownership_catalog_ports.go")
	}
	catBlock := string(catBytes)[catIdx:]
	for _, gate := range []string{"i.kind = 'reading'", "i.archived_at is null", "i.published_at is not null"} {
		if !strings.Contains(catBlock, gate) {
			t.Errorf("PublishedReadingIDsAll lacks public-catalog gate %q", gate)
		}
	}
}

func TestOnlyPublishedReadingsEarnLessonRewards(t *testing.T) {
	day := time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC)
	reads := []lessonEvidence{{itemID: "lesson", readAt: day.Add(time.Hour)}}
	if today, late := publishedReads(reads, []string{"other"}, day); today || late {
		t.Fatalf("unpublished reading earned today=%v late=%v", today, late)
	}
	if today, late := publishedReads(reads, []string{"lesson"}, day); !today || !late {
		t.Fatalf("published reading earned today=%v late=%v", today, late)
	}
	if today, _ := publishedReads(reads, []string{"lesson"}, day.AddDate(0, 0, 1)); today {
		t.Fatal("yesterday's reading earned today's reward")
	}
}

func TestSolvesCountAProblemOnceAndKeepAssistedRunsApart(t *testing.T) {
	runs := []runEvidence{
		{problemID: "item", passed: true, assisted: true, solved: true},
		{problemID: "problem", solved: true},
		{problemID: "free", passed: true, solved: true},
	}
	solved, attested := countSolves(runs, map[string]string{"item": "problem"})
	if solved != 2 || attested != 1 {
		t.Fatalf("solved=%d attested=%d, want 2 and 1", solved, attested)
	}
}

func nearbySQLBlocks(src, needle string, size int) []string {
	blocks := []string{}
	for offset := 0; offset < len(src); {
		relative := strings.Index(src[offset:], needle)
		if relative < 0 {
			break
		}
		start := offset + relative
		blocks = append(blocks, src[start:min(len(src), start+size)])
		offset = start + len(needle)
	}
	return blocks
}

func TestRewardIntegrityAndProblemStatsMigrationContracts(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/004_learning_and_content.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	for _, contract := range []string{
		"ingested_at timestamp with time zone default now() not null",
		"problem_submissions_ingested_idx",
		"create table public.problem_stats",
		"primary key (problem_id, language)",
		"runtime_ladder_ms integer[] default '{}'::integer[] not null",
		"create table public.problem_stats_refresh",
		"watermark timestamp with time zone default '-infinity'::timestamp with time zone not null",
	} {
		if !strings.Contains(sql, contract) {
			t.Errorf("004_learning_and_content.sql is missing contract %q", contract)
		}
	}
}

// The named check constraints on problem_stats must not collide across inline
// and table-level checks.
func TestProblemStatsConstraintNamesDoNotCollideWithGeneratedOnes(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/004_learning_and_content.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(body)
	for _, want := range []string{
		"CONSTRAINT problem_stats_accepted_lte_attempts",
		"CONSTRAINT problem_stats_solvers_lte_attempters",
	} {
		if !strings.Contains(sql, want) {
			t.Errorf("004_learning_and_content.sql is missing %q", want)
		}
	}
}

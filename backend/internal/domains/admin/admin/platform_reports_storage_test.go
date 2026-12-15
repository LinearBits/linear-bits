package admin

import (
	"strings"
	"testing"
	"time"
)

func TestPlatformReportRendersDatabaseSizeAndLargestTables(t *testing.T) {
	snapshot := platformReportSnapshot{
		GeneratedAt: time.Date(2026, 10, 15, 8, 0, 0, 0, time.UTC),
		PeriodStart: time.Date(2026, 10, 14, 8, 0, 0, 0, time.UTC),
		PeriodEnd:   time.Date(2026, 10, 15, 8, 0, 0, 0, time.UTC),
		Timezone:    "UTC",
		Health: reportHealth{
			Available: true, SchemaVersion: "290", LatestVersion: "290",
			DatabaseBytes: 3 << 30,
			TopTables: []reportTableSize{
				{Name: "public.problem_attempts", Bytes: 1200 << 20},
				{Name: "public.yjs_documents", Bytes: 640 << 20},
			},
		},
	}
	_, body := renderPlatformReport(snapshot)
	for _, want := range []string{
		"Database size: 3.00 GB",
		"1. public.problem_attempts — 1.17 GB",
		"2. public.yjs_documents — 640.0 MB",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("report missing %q:\n%s", want, body)
		}
	}
	snapshot.Health.DatabaseBytes = 0
	_, body = renderPlatformReport(snapshot)
	if strings.Contains(body, "Database size") {
		t.Fatal("an unavailable size must not render as zero")
	}
	if !strings.Contains(topTablesQuery, "limit 5") || !strings.Contains(topTablesQuery, "pg_total_relation_size") {
		t.Fatal("top tables must be the five largest by total relation size")
	}
}

func TestFormatBytes(t *testing.T) {
	for in, want := range map[int64]string{
		512:        "512 B",
		2048:       "2 KB",
		5 << 20:    "5.0 MB",
		3 << 30:    "3.00 GB",
		1536 << 20: "1.50 GB",
	} {
		if got := formatBytes(in); got != want {
			t.Errorf("formatBytes(%d) = %q, want %q", in, got, want)
		}
	}
}

package migrate

import (
	"slices"
	"testing"
	"testing/fstest"
)

func TestComposeFSAndRegistry(t *testing.T) {
	base := fstest.MapFS{
		"base/001_extensions_and_ledger.sql": &fstest.MapFile{Data: []byte("select 1;")},
		"identity/001_identity_schema.sql":   &fstest.MapFile{Data: []byte("select 2;")},
	}
	erp := fstest.MapFS{
		"erp/001_erp_schema.sql": &fstest.MapFile{Data: []byte("select 3;")},
	}
	jobs := fstest.MapFS{
		"jobs/001_jobs_schema.sql": &fstest.MapFile{Data: []byte("select 4;")},
	}
	ext := fstest.MapFS{
		"study_journal/001_study_journal_schema.sql": &fstest.MapFile{Data: []byte("select 5;")},
	}

	restoreERP := SwapModuleFSForTest("erp", erp)
	defer restoreERP()
	restoreJobs := SwapModuleFSForTest("jobs", jobs)
	defer restoreJobs()
	restoreExt := SwapModuleFSForTest("study_journal", ext)
	defer restoreExt()

	merged := ComposeFS(base, RegisteredModuleFS()...)
	runner := Tree(merged)
	versions, err := runner.Versions()
	if err != nil {
		t.Fatalf("Versions: %v", err)
	}
	want := []string{
		"base/001_extensions_and_ledger",
		"identity/001_identity_schema",
		"erp/001_erp_schema",
		"jobs/001_jobs_schema",
		"study_journal/001_study_journal_schema",
	}
	if !slices.Equal(versions, want) {
		t.Fatalf("versions = %v, want %v", versions, want)
	}
}

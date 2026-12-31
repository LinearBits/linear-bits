package migrate

import (
	"strings"
	"testing"
	"testing/fstest"
)

func TestParseModulesAndOrder(t *testing.T) {
	all, err := ParseModules("")
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(all, ","); got != "base,identity,platform,billing,learn,collab,video,erp,jobs" {
		t.Fatalf("all = %q", got)
	}

	shop, err := ParseModules("shop")
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(shop, ","); got != "base,identity,platform,erp" {
		t.Fatalf("shop = %q", got)
	}

	core, err := ParseModules("core")
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(core, ","); got != "base,identity,platform,billing,collab,video" {
		t.Fatalf("core = %q", got)
	}

	learn, err := ParseModules("learn")
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(learn, ","); got != "base,learn" {
		t.Fatalf("learn = %q", got)
	}

	erpMods, err := ParseModules("erp")
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(erpMods, ","); got != "base,erp" {
		t.Fatalf("erp = %q", got)
	}

	jobsMods, err := ParseModules("jobs")
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(jobsMods, ","); got != "base,jobs" {
		t.Fatalf("jobs = %q", got)
	}

	custom, err := ParseModules("erp,identity")
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(custom, ","); got != "base,identity,erp" {
		t.Fatalf("custom = %q", got)
	}

	if _, err := ParseModules("unknown_mod"); err == nil {
		t.Fatal("expected error for unknown module")
	}
}

func TestModularTreeFiltersModulesAndSortsCanonicalOrder(t *testing.T) {
	fsys := fstest.MapFS{
		"base/001_init.sql":       {Data: []byte("select 1;")},
		"identity/001_id.sql":     {Data: []byte("select 2;")},
		"platform/001_plat.sql":   {Data: []byte("select 3;")},
		"erp/001_erp.sql":         {Data: []byte("select 4;")},
		"billing/001_billing.sql": {Data: []byte("select 5;")},
		"learn/001_learn.sql":     {Data: []byte("select 6;")},
		"jobs/001_jobs.sql":       {Data: []byte("select 7;")},
		"collab/001_collab.sql":   {Data: []byte("select 8;")},
		"video/001_video.sql":     {Data: []byte("select 9;")},
	}

	fullVersions, err := Tree(fsys).Versions()
	if err != nil {
		t.Fatal(err)
	}
	wantFull := "base/001_init,identity/001_id,platform/001_plat,billing/001_billing,learn/001_learn,collab/001_collab,video/001_video,erp/001_erp,jobs/001_jobs"
	if got := strings.Join(fullVersions, ","); got != wantFull {
		t.Fatalf("full versions = %q, want %q", got, wantFull)
	}

	shopVersions, err := TreeWithModules(fsys, ShopModules()).Versions()
	if err != nil {
		t.Fatal(err)
	}
	wantShop := "base/001_init,identity/001_id,platform/001_plat,erp/001_erp"
	if got := strings.Join(shopVersions, ","); got != wantShop {
		t.Fatalf("shop versions = %q, want %q", got, wantShop)
	}
}

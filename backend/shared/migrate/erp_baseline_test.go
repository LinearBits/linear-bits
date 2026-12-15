package migrate

import (
	"io/fs"
	"strings"
	"testing"
)

func TestERPBaselineObjectsParseFromTheBaseline(t *testing.T) {
	body, err := fs.ReadFile(repoTree(t), ERPBaselineVersion+".sql")
	if err != nil {
		t.Fatal(err)
	}
	objs := parseERPObjects(body)
	if got := strings.Join(objs.schemas, ","); got != "analytics,automation,commerce,crm_ops,finance,kernel,people,public,supply" {
		t.Fatalf("schemas = %s", got)
	}
	if len(objs.relations) < 230 || len(objs.functions) < 60 {
		t.Fatalf("parsed %d relations, %d functions; expected full ERP baseline", len(objs.relations), len(objs.functions))
	}
	for _, name := range []string{"tenants", "users", "companies", "invoices", "employees", "appointments", "tickets", "documents"} {
		if !contains(objs.relations, name) {
			t.Fatalf("relation %s is not parsed from the baseline", name)
		}
	}
	for _, name := range []string{"schema_migrations", "erp_schema_migrations", "erp_stripe_webhook_events"} {
		if contains(objs.relations, name) {
			t.Fatalf("the baseline should not create retired relation %s", name)
		}
	}
	if got := objs.qualifier.ReplaceAllString(`REFERENCES kernel.tenants(id); public.f(); xpublic.y; finance.z`, ""); got != `REFERENCES tenants(id); f(); xpublic.y; z` {
		t.Fatalf("qualifier strip = %q", got)
	}
}

func TestERPVersionsAreTheBaselineAndLaterERPMigrations(t *testing.T) {
	got := ERPVersions([]string{
		"001_platform_extensions_and_schemas",
		ERPBaselineVersion,
		"003_identity_and_access",
		"008_erp_unified_enterprise_pillars",
		"009_platform_defaults_and_cms",
		"20261201000000_erp_add_invoice_note",
		"20261202000000_pad_only",
	})
	want := ERPBaselineVersion + ",008_erp_unified_enterprise_pillars,20261201000000_erp_add_invoice_note"
	if strings.Join(got, ",") != want {
		t.Fatalf("ERP versions = %v, want %s", got, want)
	}
}

func contains(list []string, want string) bool {
	for _, s := range list {
		if s == want {
			return true
		}
	}
	return false
}

package migrate

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestERPBaselineObjectsParseFromTheBaseline(t *testing.T) {
	erpPath := filepath.Join("..", "..", "..", "..", "linear-erp", "backend", "db", "migrations", ERPBaselineVersion+".sql")
	body, err := os.ReadFile(erpPath)
	if os.IsNotExist(err) {
		t.Skip("sibling linear-erp checkout not present")
	}
	if err != nil {
		t.Fatal(err)
	}
	objs := parseERPObjects(body)
	if got := strings.Join(objs.schemas, ","); got != "erp,public" {
		t.Fatalf("schemas = %s", got)
	}
	if len(objs.relations) < 300 || len(objs.functions) < 60 {
		t.Fatalf("parsed %d relations, %d functions; expected full ERP baseline", len(objs.relations), len(objs.functions))
	}
	for _, name := range []string{"tenants", "workspace_members", "companies", "invoices", "employees", "appointments", "tickets", "documents"} {
		if !contains(objs.relations, name) {
			t.Fatalf("relation %s is not parsed from the baseline", name)
		}
	}
	for _, name := range []string{"schema_migrations", "erp_schema_migrations", "erp_stripe_webhook_events", "noor_product_thumbnail_backups"} {
		if contains(objs.relations, name) {
			t.Fatalf("the baseline should not create retired relation %s", name)
		}
	}
	if got := objs.qualifier.ReplaceAllString(`REFERENCES erp.tenants(id); public.f(); xpublic.y; erp.z`, ""); got != `REFERENCES tenants(id); f(); xpublic.y; z` {
		t.Fatalf("qualifier strip = %q", got)
	}
}

func TestERPVersionsAreTheERPModuleMigrations(t *testing.T) {
	got := ERPVersions([]string{
		"base/001_extensions_and_ledger",
		"identity/001_identity_schema",
		"platform/001_platform_schema",
		ERPBaselineVersion,
		"erp/002_erp_defaults",
		"billing/001_billing_schema",
		"erp/20261225000000_erp_add_invoice_note",
	})
	want := ERPBaselineVersion + ",erp/002_erp_defaults,erp/20261225000000_erp_add_invoice_note"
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

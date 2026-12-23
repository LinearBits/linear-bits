package feedback

import (
	"strings"
	"testing"
)

func TestExportSupportTicketsSQLExcludesInternalVoidedAndArchivedComments(t *testing.T) {
	flat := strings.Join(strings.Fields(strings.ToLower(exportSupportTicketsSQL)), " ")
	for _, want := range []string{
		"not coalesce(x.internal, false)",
		"not coalesce(x.voided, false)",
		"not coalesce(x.archived, false)",
	} {
		if !strings.Contains(flat, want) {
			t.Fatalf("exportSupportTicketsSQL missing %q:\n%s", want, exportSupportTicketsSQL)
		}
	}
}

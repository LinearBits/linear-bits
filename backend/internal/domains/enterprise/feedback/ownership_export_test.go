package feedback

import (
	"strings"
	"testing"
)

func TestExportSupportTicketsSQLExcludesInternalVoidedAndArchivedComments(t *testing.T) {
	flat := strings.Join(strings.Fields(strings.ToLower(exportSupportTicketsSQL)), " ")
	for _, want := range []string{
		"from platform.feedback_ticket_comments x",
		"from platform.feedback_tickets f",
	} {
		if !strings.Contains(flat, want) {
			t.Fatalf("exportSupportTicketsSQL missing %q:\n%s", want, exportSupportTicketsSQL)
		}
	}
	for _, forbidden := range []string{"crm_ops.", "x.internal", "x.voided", "x.archived", "ticket_origin"} {
		if strings.Contains(flat, forbidden) {
			t.Fatalf("exportSupportTicketsSQL still references %q:\n%s", forbidden, exportSupportTicketsSQL)
		}
	}
}

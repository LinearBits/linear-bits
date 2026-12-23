package audit

import (
	"strings"
	"testing"
)

func TestClosureAuditInsertSQLOmitsDirectIdentifiers(t *testing.T) {
	if !strings.Contains(closureAuditInsertSQL, "$1::uuid, $1::text, null, null, 'self', 'self'") {
		t.Fatalf("closure audit row stores an actor_email: %s", closureAuditInsertSQL)
	}
	if !strings.Contains(closureAuditInsertSQL, "$3, null, null)") {
		t.Fatalf("closure audit row stores the IP or user agent: %s", closureAuditInsertSQL)
	}
}

package pgkit

import (
	"errors"
	"fmt"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestNewUUIDFormat(t *testing.T) {
	id, err := NewUUID()
	if err != nil {
		t.Fatalf("NewUUID error: %v", err)
	}
	if len(id) != 36 {
		t.Fatalf("NewUUID length = %d, want 36", len(id))
	}
	if id[8] != '-' || id[13] != '-' || id[18] != '-' || id[23] != '-' {
		t.Fatalf("NewUUID invalid hyphen positions: %s", id)
	}
	if id[14] != '4' {
		t.Fatalf("NewUUID version is not 4: %s", id)
	}
	parsed, err := ParseUUID(id)
	if err != nil || !parsed.Valid {
		t.Fatalf("ParseUUID failed on minted UUID: %v", err)
	}
}

func TestParseUUIDs(t *testing.T) {
	// Empty slice should return nil, nil without allocating:
	empty, err := ParseUUIDs(nil)
	if err != nil || empty != nil {
		t.Fatalf("ParseUUIDs(nil) = (%v, %v), want (nil, nil)", empty, err)
	}
	emptySlice, err := ParseUUIDs([]string{})
	if err != nil || emptySlice != nil {
		t.Fatalf("ParseUUIDs([]) = (%v, %v), want (nil, nil)", emptySlice, err)
	}

	u1, _ := NewUUID()
	u2, _ := NewUUID()
	parsed, err := ParseUUIDs([]string{u1, u2})
	if err != nil {
		t.Fatalf("ParseUUIDs error: %v", err)
	}
	if len(parsed) != 2 || !parsed[0].Valid || !parsed[1].Valid {
		t.Fatalf("ParseUUIDs failed to parse valid UUIDs")
	}

	_, err = ParseUUIDs([]string{u1, "invalid-uuid"})
	if err == nil {
		t.Fatal("ParseUUIDs should fail on invalid UUID")
	}
}

func TestIsForeignKeyViolation(t *testing.T) {
	fk := fmt.Errorf("insert: %w", &pgconn.PgError{Code: "23503"})
	if !IsForeignKeyViolation(fk) {
		t.Fatal("wrapped 23503 should be a foreign key violation")
	}
	if IsForeignKeyViolation(&pgconn.PgError{Code: "23505"}) {
		t.Fatal("23505 is a unique violation, not a foreign key violation")
	}
	if IsForeignKeyViolation(errors.New("plain")) || IsForeignKeyViolation(nil) {
		t.Fatal("non-pg errors are not foreign key violations")
	}
}

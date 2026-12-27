package pgkit

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"regexp"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// NewSessionToken mints a random hex session token.
func NewSessionToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// roomCodeAlphabet mirrors hub.NormalizeRoomCode's alphabet (no I, O, 0 or 1)
// so a minted code survives normalization unchanged. Its length is a power of
// two, which keeps the modulo below unbiased.
const roomCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

// personalRoomCodeLength is capped by hub.NormalizeRoomCode's 12-character
// limit and gives 60 bits, because knowing the code is by itself enough to
// join and write in the owner's freeform room.
const personalRoomCodeLength = 12

// NewPersonalRoomCode mints an uppercase room code.
func NewPersonalRoomCode() (string, error) {
	b := make([]byte, personalRoomCodeLength)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	for i, x := range b {
		b[i] = roomCodeAlphabet[int(x)%len(roomCodeAlphabet)]
	}
	return string(b), nil
}

// IsUniqueViolation reports Postgres unique constraint violations.
func IsUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// IsForeignKeyViolation reports Postgres foreign key violations, e.g. a row
// referencing an id that does not exist.
func IsForeignKeyViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

// IsUndefinedTable reports a missing relation (schema or table dropped).
func IsUndefinedTable(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "42P01"
}

// NormalizeJSON coerces JSON numbers to int64 where exact.
func NormalizeJSON(v any) any {
	switch x := v.(type) {
	case map[string]any:
		out := make(map[string]any, len(x))
		for k, val := range x {
			out[k] = NormalizeJSON(val)
		}
		return out
	case []any:
		out := make([]any, len(x))
		for i, val := range x {
			out[i] = NormalizeJSON(val)
		}
		return out
	case string:
		return x
	case float64:
		if !math.IsNaN(x) && !math.IsInf(x, 0) && x >= -9223372036854775808.0 && x < 9223372036854775808.0 && x == math.Trunc(x) {
			return int64(x)
		}
		return x
	default:
		return v
	}
}

// NewUUID mints a random UUID v4 string (xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx).
func NewUUID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40 // version 4
	b[8] = (b[8] & 0x3f) | 0x80 // variant 10
	var buf [36]byte
	hex.Encode(buf[0:8], b[0:4])
	buf[8] = '-'
	hex.Encode(buf[9:13], b[4:6])
	buf[13] = '-'
	hex.Encode(buf[14:18], b[6:8])
	buf[18] = '-'
	hex.Encode(buf[19:23], b[8:10])
	buf[23] = '-'
	hex.Encode(buf[24:36], b[10:16])
	return string(buf[:]), nil
}

var canonicalUUIDPattern = regexp.MustCompile(`^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[1-8][a-fA-F0-9]{3}-[89abAB][a-fA-F0-9]{3}-[a-fA-F0-9]{12}$`)

// IsCanonicalUUID reports whether id matches the strict 36-char RFC/v1-v8 UUID form.
func IsCanonicalUUID(id string) bool {
	return canonicalUUIDPattern.MatchString(id)
}

// ParseUUID parses a string into pgtype.UUID.
func ParseUUID(id string) (pgtype.UUID, error) {
	var uid pgtype.UUID
	if err := uid.Scan(id); err != nil {
		return uid, fmt.Errorf("invalid uuid: %w", err)
	}
	return uid, nil
}

// ResourceUUID parses a client-supplied resource id. ok is false for malformed
// values (e.g. guest "local-…" pointers) so repositories can treat them as
// not-found instead of bubbling a 500.
func ResourceUUID(id string) (pgtype.UUID, bool) {
	uid, err := ParseUUID(id)
	if err != nil {
		return uid, false
	}
	return uid, true
}

// ParseUUIDs parses a slice of UUID strings.
func ParseUUIDs(ids []string) ([]pgtype.UUID, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	out := make([]pgtype.UUID, len(ids))
	for i, id := range ids {
		uid, err := ParseUUID(id)
		if err != nil {
			return nil, err
		}
		out[i] = uid
	}
	return out, nil
}

// OptionalText converts an optional string pointer to pgtype.Text.
func OptionalText(s *string) pgtype.Text {
	if s == nil {
		return pgtype.Text{}
	}
	return pgtype.Text{String: *s, Valid: true}
}

// IsNoRows reports pgx.ErrNoRows.
func IsNoRows(err error) bool {
	return errors.Is(err, pgx.ErrNoRows)
}

// JSONBytesToAny unmarshals JSON bytes to any with normalization.
func JSONBytesToAny(b []byte) any {
	if len(b) == 0 {
		return nil
	}
	var out any
	if json.Unmarshal(b, &out) == nil {
		return NormalizeJSON(out)
	}
	return string(b)
}

// PgUUIDString returns the string form of a pgtype.UUID.
func PgUUIDString(u pgtype.UUID) string {
	if !u.Valid {
		return ""
	}
	return u.String()
}

// PgTextString returns the string form of pgtype.Text.
func PgTextString(t pgtype.Text) string {
	if !t.Valid {
		return ""
	}
	return t.String
}

// PgInt4Int returns int from pgtype.Int4.
func PgInt4Int(i pgtype.Int4) int {
	if !i.Valid {
		return 0
	}
	return int(i.Int32)
}

// PgInt4Ptr returns *int from pgtype.Int4, or nil when null.
func PgInt4Ptr(i pgtype.Int4) *int {
	if !i.Valid {
		return nil
	}
	v := int(i.Int32)
	return &v
}

// PgTimestamptzTime returns time from pgtype.Timestamptz.
func PgTimestamptzTime(t pgtype.Timestamptz) time.Time {
	if !t.Valid {
		return time.Time{}
	}
	return t.Time
}

// PgTimestamptzRFC3339 formats a timestamptz as RFC3339Nano UTC.
func PgTimestamptzRFC3339(t pgtype.Timestamptz) string {
	if !t.Valid || t.InfinityModifier != pgtype.Finite {
		return ""
	}
	return t.Time.UTC().Format(time.RFC3339Nano)
}

// PgDateString formats a pgtype.Date as YYYY-MM-DD.
func PgDateString(d pgtype.Date) string {
	if !d.Valid || d.InfinityModifier != pgtype.Finite {
		return ""
	}
	return d.Time.Format("2006-01-02")
}

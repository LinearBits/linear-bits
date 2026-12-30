package database

import (
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/shared/pgkit"
)

func NewSessionToken() (string, error)                 { return pgkit.NewSessionToken() }
func NewPersonalRoomCode() (string, error)             { return pgkit.NewPersonalRoomCode() }
func IsUniqueViolation(err error) bool                 { return pgkit.IsUniqueViolation(err) }
func IsUndefinedTable(err error) bool                  { return pgkit.IsUndefinedTable(err) }
func NewUUID() (string, error)                         { return pgkit.NewUUID() }
func ParseUUID(id string) (pgtype.UUID, error)         { return pgkit.ParseUUID(id) }
func ResourceUUID(id string) (pgtype.UUID, bool)       { return pgkit.ResourceUUID(id) }
func ParseUUIDs(ids []string) ([]pgtype.UUID, error)   { return pgkit.ParseUUIDs(ids) }
func OptionalText(s *string) pgtype.Text               { return pgkit.OptionalText(s) }
func IsNoRows(err error) bool                          { return pgkit.IsNoRows(err) }
func JSONBytesToAny(b []byte) any                      { return pgkit.JSONBytesToAny(b) }
func PgUUIDString(u pgtype.UUID) string                { return pgkit.PgUUIDString(u) }
func PgTextString(t pgtype.Text) string                { return pgkit.PgTextString(t) }
func PgInt4Int(i pgtype.Int4) int                      { return pgkit.PgInt4Int(i) }
func PgInt4Ptr(i pgtype.Int4) *int                     { return pgkit.PgInt4Ptr(i) }
func PgTimestamptzTime(t pgtype.Timestamptz) time.Time { return pgkit.PgTimestamptzTime(t) }
func PgTimestamptzRFC3339(t pgtype.Timestamptz) string { return pgkit.PgTimestamptzRFC3339(t) }
func PgDateString(d pgtype.Date) string                { return pgkit.PgDateString(d) }

package database

import (
	"encoding/json"

	"github.com/LinearBits/linear-bits/shared/pgkit"
)

// JSONBSafe is pgtext.JSONB: raw in a form a Postgres jsonb column accepts.
func JSONBSafe(raw json.RawMessage) (json.RawMessage, error) {
	return pgkit.JSONBSafe(raw)
}

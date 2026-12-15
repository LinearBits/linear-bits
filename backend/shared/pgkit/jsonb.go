package pgkit

import (
	"encoding/json"

	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// JSONBSafe is pgtext.JSONB: raw in a form a Postgres jsonb column accepts.
func JSONBSafe(raw json.RawMessage) (json.RawMessage, error) {
	return pgtext.JSONB(raw)
}

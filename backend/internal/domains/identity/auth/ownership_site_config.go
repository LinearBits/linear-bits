package auth

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// LoadSiteConfigValue returns the raw JSON value for key in platform.site_config.
// ok is false when the key does not exist.
func LoadSiteConfigValue(ctx context.Context, q database.DBTX, key string) ([]byte, bool, error) {
	if q == nil {
		return nil, false, nil
	}
	var raw []byte
	err := q.QueryRow(ctx, `select value from platform.site_config where key = $1`, key).Scan(&raw)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return raw, true, nil
}

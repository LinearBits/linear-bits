package auth

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// HasVerifiedPhone reports whether profileID proved ownership of phoneE164 via
// OTP sign-in.
func HasVerifiedPhone(ctx context.Context, q database.DBTX, profileID, phoneE164 string) (bool, error) {
	var verified bool
	err := q.QueryRow(ctx, `
select exists (
  select 1 from identity.auth_identities
  where profile_id = $1::uuid and provider = 'phone' and phone_verified and phone_e164 = $2
)`, profileID, phoneE164).Scan(&verified)
	return verified, err
}

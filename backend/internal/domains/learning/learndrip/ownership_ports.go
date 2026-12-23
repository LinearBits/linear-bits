package learndrip

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// EnsureUnsubscribeToken returns the profile's drip unsubscribe token
// (creating one with proposedToken when absent) when the profile is not opted
// out. Returns ("", false, nil) when the profile has opted out.
func EnsureUnsubscribeToken(
	ctx context.Context, q database.DBTX, profileID, proposedToken string,
) (string, bool, error) {
	var token string
	err := q.QueryRow(ctx, `
with opted_out as (
  select 1 from public.learning_drip_preferences dp
  where dp.profile_id = $1::uuid and dp.opted_out_at is not null
)
insert into public.learning_drip_preferences (profile_id, unsubscribe_token)
select $1::uuid, $2
where not exists (select 1 from opted_out)
on conflict (profile_id) do update set profile_id = excluded.profile_id
where public.learning_drip_preferences.opted_out_at is null
returning unsubscribe_token`, profileID, proposedToken).Scan(&token)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return token, true, nil
}

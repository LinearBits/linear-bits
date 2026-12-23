package youtubestudio

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/shared/aispend"
)

// studioAIDailyLedger implements aispend.AccountLedger on the admin's studio
// preferences row, which holds one UTC day's tally: a call on a later day
// starts it again. The preferences writes never touch these columns, and a
// row it creates carries the same defaults a missing row reads as.
type studioAIDailyLedger struct{ h *Handler }

func (l studioAIDailyLedger) ReserveAccountDay(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) error {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.ReserveAccountDay(ctx, account, day, cost, ceiling)
	}
	if ceiling > 0 && cost > float64(ceiling) {
		return aispend.ErrAccountDailyCeiling
	}
	result, err := l.h.db.Pool().Exec(ctx, `
		INSERT INTO public.youtube_studio_preferences (profile_id, ai_spend_day, ai_spend_cents, ai_spend_calls)
		VALUES ($1, $2::date, $3, 1)
		ON CONFLICT (profile_id) DO UPDATE SET
			ai_spend_cents = CASE WHEN youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN youtube_studio_preferences.ai_spend_cents + EXCLUDED.ai_spend_cents ELSE EXCLUDED.ai_spend_cents END,
			ai_spend_calls = CASE WHEN youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN youtube_studio_preferences.ai_spend_calls + 1 ELSE 1 END,
			ai_spend_day = EXCLUDED.ai_spend_day
		WHERE (youtube_studio_preferences.ai_spend_day IS NULL OR youtube_studio_preferences.ai_spend_day <= EXCLUDED.ai_spend_day)
		AND ($4::bigint <= 0 OR CASE WHEN youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
			THEN youtube_studio_preferences.ai_spend_cents ELSE 0 END + EXCLUDED.ai_spend_cents <= $4::numeric)
	`, account, day.UTC().Format("2006-01-02"), cost, ceiling)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return aispend.ErrAccountDailyCeiling
	}
	return nil
}

func (l studioAIDailyLedger) AdjustAccountDay(ctx context.Context, account string, day time.Time, delta float64) error {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.AdjustAccountDay(ctx, account, day, delta)
	}
	_, err := l.h.db.Pool().Exec(ctx, `UPDATE public.youtube_studio_preferences
		SET ai_spend_cents = greatest(0, ai_spend_cents + $3::numeric)
		WHERE profile_id = $1 AND ai_spend_day = $2::date`, account, day.UTC().Format("2006-01-02"), delta)
	return err
}

func (l studioAIDailyLedger) AddAccountDay(ctx context.Context, account string, day time.Time, costCents float64) error {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.AddAccountDay(ctx, account, day, costCents)
	}
	_, err := l.h.db.Pool().Exec(ctx, `
		INSERT INTO public.youtube_studio_preferences (profile_id, ai_spend_day, ai_spend_cents, ai_spend_calls)
		VALUES ($1, $2::date, $3, 1)
		ON CONFLICT (profile_id) DO UPDATE SET
			ai_spend_cents = CASE WHEN public.youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN public.youtube_studio_preferences.ai_spend_cents + EXCLUDED.ai_spend_cents
				ELSE EXCLUDED.ai_spend_cents END,
			ai_spend_calls = CASE WHEN public.youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN public.youtube_studio_preferences.ai_spend_calls + 1
				ELSE 1 END,
			ai_spend_day = EXCLUDED.ai_spend_day
	`, account, day.UTC().Format("2006-01-02"), max(costCents, 0))
	return err
}

func (l studioAIDailyLedger) AccountDayCents(ctx context.Context, account string, day time.Time) (float64, error) {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.AccountDayCents(ctx, account, day)
	}
	var cents float64
	err := l.h.db.Pool().QueryRow(ctx, `
		SELECT coalesce(sum(ai_spend_cents) FILTER (WHERE ai_spend_day = $2::date), 0)::float8
		FROM public.youtube_studio_preferences
		WHERE profile_id = $1
	`, account, day.UTC().Format("2006-01-02")).Scan(&cents)
	return cents, err
}

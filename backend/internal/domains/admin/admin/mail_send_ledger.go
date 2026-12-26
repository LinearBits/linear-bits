package admin

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// MailSendLedger upserts platform.mail_send_days and returns the day's count.
func MailSendLedger(db *database.DB) mail.SendLedger {
	return func(ctx context.Context, day time.Time) (int, error) {
		var count int
		err := db.Pool().QueryRow(ctx, `
insert into platform.mail_send_days (day, count, updated_at) values ($1::date, 1, now())
on conflict (day) do update set count = platform.mail_send_days.count + 1, updated_at = now()
returning count`, day.UTC().Format("2006-01-02")).Scan(&count)
		return count, err
	}
}

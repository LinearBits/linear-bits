package engagement

import (
	"context"
	"fmt"
)

type engagementEmailCategory struct {
	Category     string `json:"category"`
	Subscribers  int    `json:"subscribers"`
	OptIns       int    `json:"optIns"`
	OptOuts      int    `json:"optOuts"`
	Unsubscribes int    `json:"unsubscribes"`
	Delivered    int    `json:"delivered"`
	Failed       int    `json:"failed"`
	Suppressed   int    `json:"suppressed"`
}

type engagementEmailMetrics struct {
	EligibleAccounts int                       `json:"eligibleAccounts"`
	Categories       []engagementEmailCategory `json:"categories"`
}

func (h *Handler) queryEngagementEmailMetrics(ctx context.Context, w engagementWindow) (engagementEmailMetrics, error) {
	out := engagementEmailMetrics{Categories: []engagementEmailCategory{
		{Category: "product_updates"},
		{Category: "progress_summary"},
		{Category: "review_digest"},
	}}
	pool := h.db.Pool()
	err := pool.QueryRow(ctx, `
select count(*)::int from public.profiles p
where not p.is_anonymous and not p.is_test and nullif(btrim(p.email),'') is not null
  and (p.email_verified_at is not null or exists (
    select 1 from public.auth_identities i where i.profile_id=p.id
      and i.email_verified and lower(btrim(i.email))=lower(btrim(p.email))
  ))`).Scan(&out.EligibleAccounts)
	if err != nil {
		return out, fmt.Errorf("email eligible accounts: %w", err)
	}
	err = pool.QueryRow(ctx, `
with eligible as (
  select p.id from public.profiles p
  where not p.is_anonymous and not p.is_test and nullif(btrim(p.email),'') is not null
    and (p.email_verified_at is not null or exists (
      select 1 from public.auth_identities i where i.profile_id=p.id
        and i.email_verified and lower(btrim(i.email))=lower(btrim(p.email))
    ))
)
select
  (select count(*)::int from public.learning_engagement_email_preferences pref join eligible e on e.id=pref.profile_id where pref.product_updates),
  (select count(*)::int from public.learning_engagement_email_preferences pref join eligible e on e.id=pref.profile_id where pref.progress_summary),
  (select count(*)::int from public.learning_reminder_preferences pref join eligible e on e.id=pref.profile_id where pref.opted_in)`).Scan(
		&out.Categories[0].Subscribers, &out.Categories[1].Subscribers, &out.Categories[2].Subscribers,
	)
	if err != nil {
		return out, fmt.Errorf("email subscribers: %w", err)
	}
	rows, err := pool.Query(ctx, `
select c.category,
       count(*) filter (where c.opted_in)::int,
       count(*) filter (where not c.opted_in)::int,
       count(*) filter (where not c.opted_in and c.source='unsubscribe')::int
from public.learning_email_preference_changes c
join public.profiles p on p.id=c.profile_id
where not p.is_anonymous and not p.is_test and c.created_at >= $1 and c.created_at < $2
group by c.category`, w.From, w.To)
	if err != nil {
		return out, fmt.Errorf("email preference transitions: %w", err)
	}
	for rows.Next() {
		var category string
		var optIns, optOuts, unsubscribes int
		if err = rows.Scan(&category, &optIns, &optOuts, &unsubscribes); err != nil {
			break
		}
		for i := range out.Categories {
			if out.Categories[i].Category == category {
				out.Categories[i].OptIns = optIns
				out.Categories[i].OptOuts = optOuts
				out.Categories[i].Unsubscribes = unsubscribes
			}
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("email preference transitions: %w", err)
	}
	rows, err = pool.Query(ctx, `
select o.event,
       count(*) filter (where o.delivered_at >= $1 and o.delivered_at < $2)::int,
       count(*) filter (where o.dead_lettered_at >= $1 and o.dead_lettered_at < $2)::int,
       count(*) filter (where o.suppressed_at >= $1 and o.suppressed_at < $2)::int
from kernel.notification_email_outbox o
where o.event in ('product_updates','progress_summary','review_digest')
  and ((o.delivered_at >= $1 and o.delivered_at < $2)
    or (o.dead_lettered_at >= $1 and o.dead_lettered_at < $2)
    or (o.suppressed_at >= $1 and o.suppressed_at < $2))
group by o.event`, w.From, w.To)
	if err != nil {
		return out, fmt.Errorf("email delivery metrics: %w", err)
	}
	for rows.Next() {
		var event string
		var delivered, failed, suppressed int
		if err = rows.Scan(&event, &delivered, &failed, &suppressed); err != nil {
			break
		}
		for i := range out.Categories {
			if out.Categories[i].Category == event {
				out.Categories[i].Delivered = delivered
				out.Categories[i].Failed = failed
				out.Categories[i].Suppressed = suppressed
			}
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("email delivery metrics: %w", err)
	}
	return out, nil
}

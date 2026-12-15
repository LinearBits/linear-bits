package learndrip

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/url"
	"strings"
)

func newUnsubscribeToken() (string, error) {
	var b [32]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(b[:]), nil
}

// unsubscribeURL returns the profile's unsubscribe link, creating its token the
// first time a mail is composed for it.
func (w *Worker) unsubscribeURL(ctx context.Context, profileID string) (string, error) {
	token, err := newUnsubscribeToken()
	if err != nil {
		return "", err
	}
	var stored string
	// The no-op update only exists so RETURNING yields the existing token too.
	if err := w.pool.QueryRow(ctx, `
insert into public.learning_drip_preferences (profile_id, unsubscribe_token)
values ($1::uuid, $2)
on conflict (profile_id) do update set profile_id = excluded.profile_id
returning unsubscribe_token`, profileID, token).Scan(&stored); err != nil {
		return "", err
	}
	return strings.TrimRight(w.unsubscribeBase, "/") + UnsubscribePath + "?token=" + url.QueryEscape(stored), nil
}

// unsubscribeURLs resolves or creates unsubscribe links for a whole page of
// recipients in one batched round-trip instead of one upsert per recipient.
func (w *Worker) unsubscribeURLs(ctx context.Context, recipients []dripRecipient) (map[string]string, error) {
	if len(recipients) == 0 || w.pool == nil {
		return nil, nil
	}
	ids := make([]string, 0, len(recipients))
	tokens := make([]string, 0, len(recipients))
	seen := make(map[string]struct{}, len(recipients))
	for _, rec := range recipients {
		if _, dup := seen[rec.ProfileID]; dup {
			continue
		}
		seen[rec.ProfileID] = struct{}{}
		tok, err := newUnsubscribeToken()
		if err != nil {
			return nil, err
		}
		ids = append(ids, rec.ProfileID)
		tokens = append(tokens, tok)
	}
	rows, err := w.pool.Query(ctx, `
insert into public.learning_drip_preferences (profile_id, unsubscribe_token)
select * from unnest($1::uuid[], $2::text[])
on conflict (profile_id) do update set profile_id = excluded.profile_id
returning profile_id::text, unsubscribe_token`, ids, tokens)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	prefix := strings.TrimRight(w.unsubscribeBase, "/") + UnsubscribePath + "?token="
	out := make(map[string]string, len(ids))
	for rows.Next() {
		var profileID, stored string
		if err := rows.Scan(&profileID, &stored); err != nil {
			return nil, err
		}
		out[profileID] = prefix + url.QueryEscape(stored)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

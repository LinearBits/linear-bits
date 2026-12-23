package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) applyContentAccessUpdateTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	changes []contentAccessChange,
	reason string,
) (int, error) {
	changed := 0
	err := h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		n, entry, err := applyContentAccessChanges(ctx, tx, changes, reason)
		changed = n
		return entry, err
	})
	return changed, err
}

// applyContentAccessChanges validates the ids against the live catalog, then
// writes only plan paywalls, inside the caller's transaction.
func applyContentAccessChanges(
	ctx context.Context, tx pgx.Tx, changes []contentAccessChange, reason string,
) (int, auditEntry, error) {
	var courseIDs, problemIDs []string
	for _, c := range changes {
		if c.refType == "course" {
			courseIDs = append(courseIDs, c.id)
		} else {
			problemIDs = append(problemIDs, c.id)
		}
	}

	unknownCourses, err := unknownIDs(ctx, tx,
		`select id from public.courses where id = any($1) and archived_at is null`, courseIDs)
	if err != nil {
		return 0, auditEntry{}, err
	}
	unknownProblems, err := unknownIDs(ctx, tx,
		`select id from public.problems where id = any($1) and archived_at is null`, problemIDs)
	if err != nil {
		return 0, auditEntry{}, err
	}
	if len(unknownCourses)+len(unknownProblems) > 0 {
		var parts []string
		if len(unknownCourses) > 0 {
			parts = append(parts, "unknown course ids: "+strings.Join(unknownCourses, ", "))
		}
		if len(unknownProblems) > 0 {
			parts = append(parts, "unknown problem ids: "+strings.Join(unknownProblems, ", "))
		}
		return 0, auditEntry{}, badContentAccess("%s", strings.Join(parts, "; "))
	}

	// Lock the rows that exist so a concurrent edit in Paywalls cannot turn
	// a plan row into an offer row between this read and the write below.
	existing := map[paywallKey]contentPaywallRow{}
	rows, err := tx.Query(ctx, `
select ref_type, ref_id, coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls
where (ref_type = 'course' and ref_id = any($1))
   or (ref_type = 'problem' and ref_id = any($2))
for update`, nonNilStrings(courseIDs), nonNilStrings(problemIDs))
	if err != nil {
		return 0, auditEntry{}, err
	}
	for rows.Next() {
		var key paywallKey
		var row contentPaywallRow
		if err := rows.Scan(&key.refType, &key.refID, &row.entitlement, &row.offer, &row.preview); err != nil {
			rows.Close()
			return 0, auditEntry{}, err
		}
		row.entitlement = strings.TrimSpace(row.entitlement)
		row.offer = strings.TrimSpace(row.offer)
		existing[key] = row
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, auditEntry{}, err
	}

	var conflicts []string
	for _, c := range changes {
		if row, ok := existing[paywallKey{c.refType, c.id}]; ok && !row.isPlan() {
			conflicts = append(conflicts, c.refType+" "+c.id+" ("+describeRequirement(row.requirement())+")")
		}
	}
	if len(conflicts) > 0 {
		return 0, auditEntry{}, &contentAccessInputError{
			status: http.StatusConflict,
			msg: "not a plan paywall, edit it in Billing Catalog → Paywalls: " +
				strings.Join(conflicts, "; "),
		}
	}

	var before, after contentAccessAudit
	changed, madePro, madeFree := 0, 0, 0
	for _, c := range changes {
		_, wasPro := existing[paywallKey{c.refType, c.id}]
		before.set(c.refType, c.id, accessLabel(wasPro))
		after.set(c.refType, c.id, accessLabel(c.isPro))
		if wasPro == c.isPro {
			continue
		}
		if c.isPro {
			tag, err := tx.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview)
values ($1, $2, $3, true)
on conflict (ref_type, ref_id) do nothing`, c.refType, c.id, contentAccessEntitlement)
			if err != nil {
				return 0, auditEntry{}, err
			}
			if tag.RowsAffected() == 0 {
				// Inserted by someone else since the locked read. A plan row
				// already says what was asked; anything else is a conflict.
				var row contentPaywallRow
				if err := tx.QueryRow(ctx, `
select coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls where ref_type = $1 and ref_id = $2 for update`, c.refType, c.id).Scan(
					&row.entitlement, &row.offer, &row.preview); err != nil {
					return 0, auditEntry{}, err
				}
				row.entitlement, row.offer = strings.TrimSpace(row.entitlement), strings.TrimSpace(row.offer)
				if !row.isPlan() {
					return 0, auditEntry{}, &contentAccessInputError{
						status: http.StatusConflict,
						msg: "not a plan paywall, edit it in Billing Catalog → Paywalls: " +
							c.refType + " " + c.id + " (" + describeRequirement(row.requirement()) + ")",
					}
				}
				before.set(c.refType, c.id, "pro")
				continue
			}
			madePro++
		} else {
			tag, err := tx.Exec(ctx, `
delete from billing.paywalls
where ref_type = $1 and ref_id = $2
  and required_entitlement = $3
  and coalesce(btrim(required_offer_id), '') = ''`, c.refType, c.id, contentAccessEntitlement)
			if err != nil {
				return 0, auditEntry{}, err
			}
			if tag.RowsAffected() == 0 {
				before.set(c.refType, c.id, "free")
				continue
			}
			madeFree++
		}
		changed++
	}

	beforeJSON, err := json.Marshal(before)
	if err != nil {
		return 0, auditEntry{}, err
	}
	afterJSON, err := json.Marshal(after)
	if err != nil {
		return 0, auditEntry{}, err
	}
	summary := fmt.Sprintf("Content access: %s, %s (%d to Pro, %d to Free) — %s",
		countNoun(len(courseIDs), "course"), countNoun(len(problemIDs), "problem"),
		madePro, madeFree, reason)
	return changed, auditEntry{
		Action:   contentAccessAuditAction,
		Resource: "billing_paywall",
		RecordID: "content_access",
		Summary:  summary,
		Before:   beforeJSON,
		After:    afterJSON,
	}, nil
}

// unknownIDs returns the ids the query (selecting one id column for
// `id = any($1)`) does not find, sorted.
func unknownIDs(ctx context.Context, tx pgx.Tx, query string, ids []string) ([]string, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := tx.Query(ctx, query, ids)
	if err != nil {
		return nil, err
	}
	found := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		found[id] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var missing []string
	for _, id := range ids {
		if !found[id] {
			missing = append(missing, id)
		}
	}
	sort.Strings(missing)
	return missing, nil
}

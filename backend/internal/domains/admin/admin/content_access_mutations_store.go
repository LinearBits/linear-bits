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
		n, entry, err := h.applyContentAccessChanges(ctx, tx, changes, reason)
		changed = n
		return entry, err
	})
	return changed, err
}

func (h *Handler) applyContentAccessChanges(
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

	pwRows, err := h.h1.Billing.LockContentPaywallsTx(ctx, tx, courseIDs, problemIDs)
	if err != nil {
		return 0, auditEntry{}, err
	}
	existing := make(map[paywallKey]contentPaywallRow, len(pwRows))
	for _, r := range pwRows {
		existing[paywallKey{r.RefType, r.RefID}] = contentPaywallRow{
			entitlement: r.Entitlement, offer: r.Offer, preview: r.Preview,
		}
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
			inserted, conflictRow, err := h.h1.Billing.InsertPlanPaywallNoConflictTx(ctx, tx, c.refType, c.id, contentAccessEntitlement)
			if err != nil {
				return 0, auditEntry{}, err
			}
			if !inserted {
				row := contentPaywallRow{
					entitlement: conflictRow.Entitlement, offer: conflictRow.Offer, preview: conflictRow.Preview,
				}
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
			deleted, err := h.h1.Billing.DeletePlanPaywallIfExactTx(ctx, tx, c.refType, c.id, contentAccessEntitlement)
			if err != nil {
				return 0, auditEntry{}, err
			}
			if !deleted {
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

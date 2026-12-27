# Feedback (`/admin/feedback`)

Console access rules (including the `support` role's reach) are in
[docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md#what-each-role-actually-sees).

- **Feedback.** An Overdue badge and quick filter for open reports with no staff reply in 48 hours,
  and a Newest / Oldest / Priority / Last activity sort (Feedback view).
- **Feedback triage workflow.** A report can be _about_ one thing
  (`target_type`/`target_id`, e.g. `problem:two-sum`), carries operator `tags`, and can be merged
  into another report (`duplicate_of`, one level deep; reopening un-merges). Status patches and
  merges email the reporter only when the operator leaves `notifyReporter` on, and closing a parent
  also mails everyone merged into it; internal tasks never mail. Reporters rate closed tickets
  (`csat`, 1–5) from `/profile#support`. Routes live in `backend/internal/domains/enterprise/feedback/workflow.go`:
  bulk patch (≤100 ids, per-row result), merge, duplicates, activity (audit log + thread + rating),
  tags, saved replies (`{{…}}` variables beyond the ticket's own are asked for before the text goes in, with ready replies to start from in `savedReplyTemplates.ts`; create, edit, and delete each audited under `product_feedback` in `kernel.audit_logs`, with ticket rows stored in `crm_ops.tickets` under `ticket_origin = 'product_feedback'`), and
  `export.csv` (same filters as the inbox, formula-escaped, audited). Writes need `feedback` manage;
  reads need view. The model suggestions are view-level reads in `backend/internal/domains/enterprise/feedback/ml.go`:
  `POST /api/admin/feedback/ml/triage` (≤200 ids) and
  `GET /api/admin/feedback/{id}/possible-duplicates` (earlier unmerged reports, open reports only);
  both answer `{available:false, reason}` when the pad service or a promoted model is missing.

How the inbox draws those suggestions is in [ML Lab](../ml/README.md).

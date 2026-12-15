// Package feedback captures visitor and user product feedback (bugs, ideas,
// improvements) together with the page context it was reported from, and serves
// the admin triage surface over it.
//
// Submission is deliberately open to anonymous callers — the widest funnel wins
// more signal than an auth wall — so the public write path is validated hard,
// origin-checked by the transport layer, and rate limited more tightly than the
// general API budget.
//
// # Two forms, one table
//
// POST /api/feedback serves both the reporter form and the operator "Report a
// task" form. A task and a bug report share every column that matters — kind,
// severity, status, priority, assignee, thread, page context, capture — so a
// second table would fork the inbox, the stats, the reply thread and the
// retention sweep to store the same fields twice. What differs is one bit,
// is_internal (migration 215), plus the triage state an operator sets while
// filing.
//
// # The operator gate
//
// SubmitInput carries five privileged fields: priority, status, assignToMe,
// adminNote and internal. They are NOT trusted from the body. normalize zeroes
// every one of them on the way in; handleSubmit re-applies them, through
// normalizeOperator, only for a session that already passes canTriage — i.e.
// somebody who could set the same values by hand in the triage console a
// second later. An unprivileged client that sends them files an ordinary
// feedback row instead; nothing is rejected and nothing is escalated. Client
// code that renders the operator form is an affordance, never an access
// decision. See operator_capture_test.go.
package feedback

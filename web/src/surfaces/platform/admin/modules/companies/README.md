# Company Plans (`/admin/companies`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md), and
how a company plan is sold and billed is in
[docs/BILLING-ENGINE.md](../../../../../../../docs/BILLING-ENGINE.md#enterprise-plan).

Company Plans is owner-only. **Seat prices** sets what a person costs per month and per year, the
fewest people a company can buy for, and how many people it takes for the price to stop rising.
Putting a price on sale creates the matching Stripe price; companies that already pay keep theirs.
**Billed by invoice** adds a company that pays outside Stripe, with its seats and last day, and
emails its owner an invitation. **Companies** lists every company plan with its owner, seats used,
monthly amount and paid-until date; an invoiced company's terms are edited in its details sidebar.
An owner who was invited and has not joined shows as _(invited)_. The details sidebar of a
company nobody runs gives it an owner: someone already in it takes over at once, anyone else gets
an invitation that replaces the old one. A company whose period was refunded shows as _Paused_.

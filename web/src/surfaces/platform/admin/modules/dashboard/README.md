# Operations overview (`/admin/overview`)

The full operations overview at `/admin/overview` is platform-admin only. Console-wide rules are in
[docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

- **Overview.** The module directory and quick-action panels are gone (Home and the sidebar cover
  them); "View all operation history" opens the Audit log. Activity rows and client error groups
  open in the details sidebar (a group's triage actions sit in its footer). The Learning panel's
  retention cards read the metrics payload's `acquisition` block: D1/D7/D30 returns of members
  activated in the last 90 days, free → Pro, paid D30 and the active-days distribution, cached like
  the funnels. The Health gauge has one segment per health chip.

The overview polls `/api/admin/metrics` every 30 seconds. The API process caches its heavy
aggregates, so any number of open tabs cost one scan per window: the customer-operations block for
20 seconds, the KPI count tiles and the Jobs overlay for 1 minute (`dashboardCountsTTL`), and the
acquisition and wallet cards for 2 minutes (`analyticsMetricsTTL`). A card can therefore trail the
database by that long, and a failed read shows as unavailable rather than as the last good number. A
failed signup-series read marks that trend unavailable while leaving the other metrics visible. A
failed database probe reports its latency as unreachable, and an unreadable refund ledger marks the
Refunded tile unavailable rather than showing $0. If a whole poll fails, the overview keeps the
previous figures under a "Last refresh failed" notice, the refresh chip reads degraded with the
figures' age, and the Health panel reports the database as unknown rather than its last latency.

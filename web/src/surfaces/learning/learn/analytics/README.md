# Learning analytics

Code Echoes uses the authored index shared by the Problem Book and Type Along. On
`/learn/analytics`, `MlAndCoachIntelligenceSection.tsx` surfaces local FSRS scheduling defaults,
attempt-derived skill mastery (`GET /api/learning/mastery`), next-up recommendations ordered by
review due dates and weak skills (`GET /api/learning/recommendations`), and the Saved AI Coach
Guidance library. Telemetry cards distinguish failed requests from successful empty
results and offer a retry. The retention chart uses graded review cards. The Coach library reloads
answers when opened and applies deletion events to both the current list and any in-flight read.
For a signed-in learner the Analytics streak, active days and study export are the server's
(`GET /api/learning/streak`, read through `../dashboard/useAccountStreak.ts`, which the dashboard and
habit strip share): every learning write on any device records the day, and freezes are applied.
A guest, or an account whose read has not answered, sees the local activity calendar, which
applies freeze dates and advances when the page stays open overnight.
Expand Week Activity to move through seven-day windows, see active days and compare each
window with its predecessor. The weekly goal and exported metrics always use the latest week.
The suite tab includes section jump links and a one-click **Compile Cheat Sheet (.md)** exporter
that merges personal problem notes, confidence gotchas, weak patterns, and bookmarks.

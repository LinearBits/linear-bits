# Content Studio QA panels runbook

Admin Content Studio surfaces two analytics panels. Both read Postgres only; neither needs Pad ML.

| Panel | Endpoint | Where |
|-------|----------|-------|
| Prereq audit | `GET /api/learning/prereq-audit` | Content Studio with no item selected |
| Misconceptions | `GET /api/learning/misconceptions?itemId=` | The item editor, for the selected item |

Auth: sign in as `owner`, `editor`, or an `admin` with Content Studio manage access.

## Local stack

Start PostgreSQL and apply migrations using the [local database setup](DEVELOPMENT.md#local-database),
then start Learn and the Pad API:

```bash
make start
```

## Verify

```bash
# Sign in at http://localhost:4321/admin/content
# Empty editor shows Prereq audit
# Select an item to see Misconceptions
```

## Empty / unavailable copy

| Panel | Condition | Meaning |
|-------|-----------|---------|
| Prereq audit | empty edges | No authored `items.prereqs` with enough attempt volume |
| Misconceptions | empty clusters | No wrong answers, or no answer given by at least five distinct learners (`problem_attempts.detail.picked`) |

## Production notes

- Prereq audit quality depends on catalog prereqs and learner attempt history.
- Misconceptions group identical wrong answers. Counts use one recent wrong answer per learner. Labels
  and examples appear only when at least five learners gave that answer; a missing data source is an
  error, not an empty report.

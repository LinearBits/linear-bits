# DVC datasets

Version training inputs here (Label Studio gold exports, news labels, lexicons).
The DVC remote defaults to `../.local/dvc-storage` (see `.dvc/config`).
Local model training was retired, so no pipeline stage consumes these files.

| Path | Purpose |
|---|---|
| `skills-gold/export.jsonl` | Label Studio / SkillSpan gold for pad `skills` |
| `education-gold/export.jsonl` | Label Studio gold for pad `education` |
| `resume-sections/export.jsonl` | Gold rows for pad/resume `resume_sections` |
| `news-sentiment/labels.jsonl` | `{"text","label"}` sentiment rows |

```bash
# after placing an export:
uv run dvc add data/datasets/skills-gold/export.jsonl
```

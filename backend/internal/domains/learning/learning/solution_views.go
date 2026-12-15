package learning

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// RecordSolutionView notes that the learner was served problemID's reference
// solutions (reached through itemID, which may be empty). Run passes are
// stored per catalog item, so the view is stamped on every problem item that
// places the problem; the first view is kept. A later verified pass on a
// challenge issued after the view is assisted (recordRunPassProvenance).
func (r *Repository) RecordSolutionView(ctx context.Context, profileID, problemID, itemID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	problemID = canonicalItemID(strings.TrimSpace(problemID))
	itemID = canonicalItemID(strings.TrimSpace(itemID))
	if problemID == "" && itemID == "" {
		return errors.New("solution view needs a problem or item id")
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into public.problem_progress (profile_id, problem_id, solution_viewed_at, updated_at)
select $1, i.id, now(), now()
from public.items i
where i.kind = 'problem'
  and (i.id = $3 or coalesce(nullif(i.problem_id, ''), i.id) = $2)
on conflict (profile_id, problem_id) do update
set solution_viewed_at = now(), updated_at = now()
where public.problem_progress.solution_viewed_at is null`, uid, problemID, itemID)
	return err
}

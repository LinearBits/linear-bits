package feedback

import (
	"context"
	"io"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// ReporterProfileSummary holds profile columns rendered on feedback rows.
type ReporterProfileSummary struct {
	Email              string
	DisplayName        string
	PlanID             string
	SubscriptionStatus string
}

// ProfilePort abstracts reads of public.profiles owned by domains/identity/profile.
type ProfilePort interface {
	ReporterSummariesByIDs(ctx context.Context, ids []string) (map[string]ReporterProfileSummary, error)
	DisplayLabelsByIDs(ctx context.Context, ids []string) (map[string]string, error)
	SearchProfileIDs(ctx context.Context, escapedQuery string) ([]string, error)
	ListAdminCandidates(ctx context.Context, limit int) ([]identitykit.Profile, error)
}

// ScreenshotStorage persists feedback viewport captures in shared object
// storage (Railway Bucket / S3) so image bytes stay out of PostgreSQL.
type ScreenshotStorage interface {
	Upload(ctx context.Context, key string, reader io.Reader, contentType string) (string, error)
	Download(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
}

// RepositoryOption configures optional ownership ports on feedback.Repository.
type RepositoryOption func(*Repository)

// WithProfilePort wires identity/profile lookups into feedback.Repository.
func WithProfilePort(port ProfilePort) RepositoryOption {
	return func(r *Repository) {
		r.profiles = port
	}
}

// WithScreenshotStorage wires shared object storage for feedback screenshots.
func WithScreenshotStorage(store ScreenshotStorage) RepositoryOption {
	return func(r *Repository) {
		r.screenshots = store
	}
}

func (r *Repository) hydrateReporters(ctx context.Context, items []Item) error {
	if len(items) == 0 || r.profiles == nil {
		return nil
	}
	seen := make(map[string]struct{}, len(items))
	ids := make([]string, 0, len(items))
	for _, it := range items {
		if it.ProfileID == nil || *it.ProfileID == "" {
			continue
		}
		id := *it.ProfileID
		if _, dup := seen[id]; !dup {
			seen[id] = struct{}{}
			ids = append(ids, id)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	summaries, err := r.profiles.ReporterSummariesByIDs(ctx, ids)
	if err != nil {
		return err
	}
	for i := range items {
		if items[i].ProfileID == nil {
			continue
		}
		if s, ok := summaries[*items[i].ProfileID]; ok {
			items[i].ProfileEmail = s.Email
			items[i].ProfileName = s.DisplayName
			items[i].ReporterPlan = s.PlanID
			items[i].ReporterStatus = s.SubscriptionStatus
		}
	}
	return nil
}

func (r *Repository) hydrateReporter(ctx context.Context, item *Item) error {
	if item == nil || item.ProfileID == nil || *item.ProfileID == "" || r.profiles == nil {
		return nil
	}
	summaries, err := r.profiles.ReporterSummariesByIDs(ctx, []string{*item.ProfileID})
	if err != nil {
		return err
	}
	if s, ok := summaries[*item.ProfileID]; ok {
		item.ProfileEmail = s.Email
		item.ProfileName = s.DisplayName
		item.ReporterPlan = s.PlanID
		item.ReporterStatus = s.SubscriptionStatus
	}
	return nil
}

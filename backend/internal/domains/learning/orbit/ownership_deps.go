package orbit

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// ProfileSummary holds display fields hydrated from domains/identity/profile.
type ProfileSummary struct {
	DisplayName string
	AvatarSeed  string
}

// ProfilePort reads profile display fields from domains/identity/profile.
type ProfilePort interface {
	SummariesByIDs(ctx context.Context, ids []string) (map[string]ProfileSummary, error)
}

// RepositoryOption configures optional collaborators on an orbit Repository.
type RepositoryOption func(*Repository)

// WithPlanTemplateChecker wires prep's plan-template visibility check from app composition.
func WithPlanTemplateChecker(fn func(ctx context.Context, id string) (bool, error)) RepositoryOption {
	return func(r *Repository) { r.planTemplateVisible = fn }
}

// WithBundledArticleChecker wires the studio bundled-article check from app composition.
func WithBundledArticleChecker(fn func(slug string) bool) RepositoryOption {
	return func(r *Repository) { r.isBundledArticle = fn }
}

// WithCatalogVisibilityChecker wires content catalog visibility checks from app composition.
func WithCatalogVisibilityChecker(fn func(ctx context.Context, kind, id string) (bool, error)) RepositoryOption {
	return func(r *Repository) { r.catalogVisible = fn }
}

// WithArticleStatusChecker wires studio article status lookups from app composition.
func WithArticleStatusChecker(fn func(ctx context.Context, slug string) (string, bool, error)) RepositoryOption {
	return func(r *Repository) { r.articleStatus = fn }
}

// WithProfilePort wires profile display lookups from domains/identity/profile.
func WithProfilePort(port ProfilePort) RepositoryOption {
	return func(r *Repository) { r.profiles = port }
}

func (r *Repository) hydrateComments(ctx context.Context, comments []Comment) error {
	if len(comments) == 0 || r.profiles == nil {
		return nil
	}
	ids := make([]string, 0, len(comments))
	for i := range comments {
		if comments[i].authorID != "" {
			ids = append(ids, comments[i].authorID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	summaries, err := r.profiles.SummariesByIDs(ctx, ids)
	if err != nil {
		return err
	}
	for i := range comments {
		if comments[i].Author == nil {
			continue
		}
		if s, ok := summaries[comments[i].authorID]; ok {
			comments[i].Author.DisplayName = clipRunes(s.DisplayName, identitykit.MaxDisplayNameRunes)
			comments[i].Author.AvatarSeed = clipRunes(s.AvatarSeed, identitykit.MaxAvatarSeedRunes)
		}
	}
	return nil
}

func (r *Repository) hydrateComment(ctx context.Context, c Comment) (Comment, error) {
	if c.authorID == "" || r.profiles == nil {
		return c, nil
	}
	summaries, err := r.profiles.SummariesByIDs(ctx, []string{c.authorID})
	if err != nil {
		return Comment{}, err
	}
	if s, ok := summaries[c.authorID]; ok && c.Author != nil {
		c.Author.DisplayName = clipRunes(s.DisplayName, identitykit.MaxDisplayNameRunes)
		c.Author.AvatarSeed = clipRunes(s.AvatarSeed, identitykit.MaxAvatarSeedRunes)
	}
	return c, nil
}

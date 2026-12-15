package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/shared/llm"
)

// jobsAccountExport is the profile repository's account closure and export,
// with the member's Jobs sections added to the export when Jobs is mounted.
type jobsAccountExport struct {
	*profile.Repository
	jobs *jobsBridge
}

func (a jobsAccountExport) ExportProfileData(ctx context.Context, profileID string) (map[string]any, error) {
	out, err := a.Repository.ExportProfileData(ctx, profileID)
	if err != nil {
		return nil, err
	}
	if a.jobs != nil {
		sections, err := a.jobs.ExportProfileData(ctx, profileID)
		if err != nil {
			return nil, err
		}
		for key, rows := range sections {
			out[key] = rows
		}
	}
	return out, nil
}

// AnonymizeProfile deletes the member's files in media storage (résumé
// originals) before the erasure plan deletes the public.user_files rows that
// name them. Best effort, as revoking storage grants is, and only once the
// erasure itself can run, so a failed closure leaves the files in place.
func (a jobsAccountExport) AnonymizeProfile(ctx context.Context, profileID string) (bool, error) {
	if err := a.Repository.ErasureReady(ctx); err != nil {
		return false, err
	}
	if a.jobs != nil {
		a.jobs.PurgeStoredFiles(ctx, profileID)
	}
	return a.Repository.AnonymizeProfile(ctx, profileID)
}

// SetUserFileStorage uses the media store for members' uploaded files (Jobs
// résumé originals). A nil store keeps them in the database only.
func (s *Service) SetUserFileStorage(store storage.Storage) {
	if s != nil && s.jobs != nil {
		s.jobs.SetFileStore(store)
	}
}

func jobsAIWithEmbeddingMode(ai *llm.Client, mode string, padConfigured bool) *llm.Client {
	if mode == "false" || (mode != "true" && padConfigured) {
		return ai.WithoutEmbeddings()
	}
	return ai
}

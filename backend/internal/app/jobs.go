package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/shared/llm"
)

// compositeStoredFilePurger purges every bucket-backed object owned by an
// account across Jobs (résumé originals, AI Apply screenshots), Feedback
// (attached screenshots), and Study Canvas (historical version snapshots)
// before the database erasure plan deletes the rows naming those keys.
type compositeStoredFilePurger struct {
	jobs           *jobsBridge
	feedback       *feedback.Repository
	problemCanvas  *problemcanvas.Repository
}

func (p compositeStoredFilePurger) PurgeStoredFiles(ctx context.Context, profileID string) {
	if p.jobs != nil {
		p.jobs.PurgeStoredFiles(ctx, profileID)
	}
	if p.feedback != nil {
		p.feedback.PurgeScreenshotsForProfile(ctx, profileID)
	}
	if p.problemCanvas != nil {
		p.problemCanvas.PurgeVersionsForProfile(ctx, profileID)
	}
}

// jobsAccountExport is the profile repository's account closure and export,
// with the member's Jobs sections and bucket-backed canvas versions hydrated.
type jobsAccountExport struct {
	*profile.Repository
	jobs           *jobsBridge
	storedFiles    admin.StoredFilePurger
	canvasVersions *problemcanvas.Repository
}

func (a jobsAccountExport) ExportProfileData(ctx context.Context, profileID string) (map[string]any, error) {
	out, err := a.Repository.ExportProfileData(ctx, profileID)
	if err != nil {
		return nil, err
	}
	if a.canvasVersions != nil {
		a.canvasVersions.HydrateExportedVersions(ctx, profileID, out["problem_canvas_versions"])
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

// AnonymizeProfile deletes the member's files in shared object storage
// (résumé originals, feedback screenshots, and canvas version snapshots) before
// the erasure plan deletes the rows that name them. Best effort, as revoking
// storage grants is, and only once the erasure itself can run, so a failed
// closure leaves the files in place.
func (a jobsAccountExport) AnonymizeProfile(ctx context.Context, profileID string) (bool, error) {
	if err := a.Repository.ErasureReady(ctx); err != nil {
		return false, err
	}
	if a.storedFiles != nil {
		a.storedFiles.PurgeStoredFiles(ctx, profileID)
	} else if a.jobs != nil {
		a.jobs.PurgeStoredFiles(ctx, profileID)
	}
	return a.Repository.AnonymizeProfile(ctx, profileID)
}

func newAccountStoredFileWiring(
	profileRepo *profile.Repository,
	jobs *jobsBridge,
	feedbackRepo *feedback.Repository,
	problemCanvasRepo *problemcanvas.Repository,
	lateProfile *lateProfileHooks,
) admin.StoredFilePurger {
	purger := compositeStoredFilePurger{
		jobs:          jobs,
		feedback:      feedbackRepo,
		problemCanvas: problemCanvasRepo,
	}
	if lateProfile != nil {
		lateProfile.closer = jobsAccountExport{
			Repository:     profileRepo,
			jobs:           jobs,
			storedFiles:    purger,
			canvasVersions: problemCanvasRepo,
		}
	}
	return purger
}

func jobsAIWithEmbeddingMode(ai *llm.Client, mode string, padConfigured bool) *llm.Client {
	if mode == "false" || (mode != "true" && padConfigured) {
		return ai.WithoutEmbeddings()
	}
	return ai
}

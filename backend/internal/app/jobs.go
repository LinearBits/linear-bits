package app

import (
	"context"
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/llm"
)

type problemCanvasPrivacy interface {
	PurgeVersionsForProfile(ctx context.Context, profileID string)
	HydrateExportedVersions(ctx context.Context, profileID string, raw any)
}

// compositeStoredFilePurger purges every bucket-backed object owned by an
// account across Jobs (résumé originals, AI Apply screenshots), Feedback
// (attached screenshots), and Study Canvas (historical version snapshots)
// before the database erasure plan deletes the rows naming those keys.
type compositeStoredFilePurger struct {
	jobs          *jobsBridge
	feedback      *feedback.Repository
	problemCanvas problemCanvasPrivacy
}

func (p compositeStoredFilePurger) PurgeStoredFiles(ctx context.Context, profileID string) {
	if err := p.purgeStoredFilesErr(ctx, profileID); err != nil {
		slog.ErrorContext(ctx, "privacy: purge feedback screenshots failed", "profile_id", profileID, "error", err)
	}
}

func (p compositeStoredFilePurger) purgeStoredFilesErr(ctx context.Context, profileID string) error {
	if p.jobs != nil {
		p.jobs.PurgeStoredFiles(ctx, profileID)
	}
	var fbErr error
	if p.feedback != nil {
		fbErr = p.feedback.PurgeScreenshotsForProfile(ctx, profileID)
	}
	if p.problemCanvas != nil {
		p.problemCanvas.PurgeVersionsForProfile(ctx, profileID)
	}
	return fbErr
}

// jobsAccountExport is the profile repository's account closure and export,
// with the member's Jobs sections, remote federated participants, and bucket-backed canvas versions hydrated.
type jobsAccountExport struct {
	*profile.Repository
	jobs           *jobsBridge
	storedFiles    admin.StoredFilePurger
	canvasVersions problemCanvasPrivacy
	remotePrivacy  *privacy.RemoteCoordinator
}

func (a jobsAccountExport) ExportProfileData(ctx context.Context, profileID string) (map[string]any, error) {
	out, err := a.Repository.ExportProfileData(ctx, profileID)
	if err != nil {
		return nil, err
	}
	if a.canvasVersions != nil {
		if strict, ok := a.canvasVersions.(interface {
			HydrateExportedVersionsErr(context.Context, string, any) error
		}); ok {
			if err := strict.HydrateExportedVersionsErr(ctx, profileID, out["problem_canvas_versions"]); err != nil {
				return nil, err
			}
		} else {
			a.canvasVersions.HydrateExportedVersions(ctx, profileID, out["problem_canvas_versions"])
		}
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
	if a.remotePrivacy != nil && a.remotePrivacy.Active() {
		verifiedEmail := a.verifiedEmail(ctx, profileID)
		remoteSections, err := a.remotePrivacy.Export(ctx, profileID, verifiedEmail)
		if err != nil {
			return nil, err
		}
		for key, rows := range remoteSections {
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
	verifiedEmail := ""
	if a.remotePrivacy != nil && a.remotePrivacy.Active() {
		verifiedEmail = a.verifiedEmail(ctx, profileID)
		if err := a.remotePrivacy.CheckErasure(ctx, profileID, verifiedEmail); err != nil {
			return false, err
		}
	}
	if a.storedFiles != nil {
		if strict, ok := a.storedFiles.(interface {
			purgeStoredFilesErr(context.Context, string) error
		}); ok {
			if err := strict.purgeStoredFilesErr(ctx, profileID); err != nil {
				return false, err
			}
		} else {
			a.storedFiles.PurgeStoredFiles(ctx, profileID)
		}
	} else if a.jobs != nil {
		a.jobs.PurgeStoredFiles(ctx, profileID)
	}
	anonymized, err := a.Repository.AnonymizeProfile(ctx, profileID)
	if err != nil || !anonymized {
		return anonymized, err
	}
	if a.remotePrivacy != nil && a.remotePrivacy.Active() {
		if err := a.remotePrivacy.Erase(ctx, profileID, verifiedEmail); err != nil {
			return false, err
		}
	}
	return true, nil
}

func (a jobsAccountExport) verifiedEmail(ctx context.Context, profileID string) string {
	if a.Repository == nil {
		return ""
	}
	sum, err := a.Repository.ProfileSummaryByID(ctx, profileID)
	if err != nil || sum == nil || sum.EmailVerifiedAt == nil {
		return ""
	}
	return profile.JobsLinkEmail(sum.Email, true)
}

func newAccountStoredFileWiring(
	profileRepo *profile.Repository,
	jobs *jobsBridge,
	feedbackRepo *feedback.Repository,
	problemCanvasRepo problemCanvasPrivacy,
	lateProfile *lateProfileHooks,
	remotePrivacy *privacy.RemoteCoordinator,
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
			remotePrivacy:  remotePrivacy,
		}
	}
	return purger
}

func wireERPFederationHooks(
	erpHandler *erpbridge.Handler,
	fed *internalapi.Federation,
	lateProfile *lateProfileHooks,
	adminOpts *[]admin.HandlerOption,
	jobsMounted bool,
) profile.ERPDetachHook {
	var erpDetach profile.ERPDetachHook
	if erpHandler.Mounted() {
		*adminOpts = append(*adminOpts, admin.WithERPSyncHook(erpHandler.SyncPadProfile), admin.WithERPRevenueReader(erpHandler))
		lateProfile.erpSync = erpHandler.SyncPadProfile
		lateProfile.erpAdminCheck = erpHandler.WorkspacesLeftWithoutAdmin
		lateProfile.erpDetach = erpHandler.DetachPadProfile
		lateProfile.erpExport = erpHandler.ExportWorkspacesForProfile
		erpDetach = erpHandler.DetachPadProfile
	} else if fed != nil && fed.ERP != nil {
		remoteERP := fed.ERP
		erpSyncHook := func(ctx context.Context, profileID, email, displayName string) {
			if err := remoteERP.SyncPadProfile(ctx, profileID, email, displayName); err != nil {
				slog.WarnContext(ctx, "erp: remote SyncPadProfile failed", "error", err)
			}
		}
		*adminOpts = append(*adminOpts, admin.WithERPSyncHook(erpSyncHook))
		lateProfile.erpSync = erpSyncHook
		lateProfile.erpAdminCheck = remoteERP.WorkspacesLeftWithoutAdmin
		lateProfile.erpDetach = remoteERP.DetachPadProfile
		lateProfile.erpExport = func(ctx context.Context, profileID, verifiedEmail string) ([]map[string]any, error) {
			return internalapi.ERPExportMaps(ctx, remoteERP, profileID, verifiedEmail)
		}
		erpDetach = remoteERP.DetachPadProfile
	}
	*adminOpts = internalapi.WrapAdminMetricsFallback(*adminOpts, jobsMounted, fed)
	return erpDetach
}

func jobsAIWithEmbeddingMode(ai *llm.Client, mode string, padConfigured bool) *llm.Client {
	if mode == "false" || (mode != "true" && padConfigured) {
		return ai.WithoutEmbeddings()
	}
	return ai
}

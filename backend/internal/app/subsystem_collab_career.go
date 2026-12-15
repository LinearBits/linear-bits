package app

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/company"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/career/resume"
	"github.com/LinearBits/linear-bits/internal/domains/career/voiceclone"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type collabCareerBundle struct {
	interviewHandler  *interview.Handler
	collabHandler     *collab.Handler
	canvasHandler     *canvas.Handler
	calendlyHandler   *calendly.Handler
	voicecloneHandler *voiceclone.Handler
	resumeHandler     *resume.Handler
	jobsHub           *jobsBridge
	companyHandler    *company.Handler
	unwind            func()
}

func openCollabAndCareer(
	ctx context.Context,
	db *database.DB,
	cfg config.Config,
	authSvc *auth.Handler,
	profileRepo *profile.Repository,
	entEngine *entitlement.Engine,
	mailSvc *mail.Service,
	aiGuard *aispend.Guard,
	hostedDraftSpendGuard *aispend.AccountGuard,
	techskillsHandler *techskills.Handler,
	billingHandler *billing.Handler,
	profileHandler *profile.Handler,
) (*collabCareerBundle, error) {
	interviewRepo := interview.NewRepository(db)
	calendlyRepo := calendly.NewRepository(db)
	calendlyRepo.SetBoardProvisioner(func(ctx context.Context, tx pgx.Tx, bookingID, ownerID, title string, limit int) (string, error) {
		id, err := interview.ProvisionBookingBoard(ctx, tx, bookingID, ownerID, title, limit)
		if errors.Is(err, interview.ErrBoardLimitReached) {
			return "", calendly.ErrBoardLimitReached
		}
		return id, err
	})
	calendlyHandler := calendly.NewHandler(calendlyRepo, authSvc, profileRepo, calendly.NewNotifierFromEnv(mailSvc))
	calendlyHandler.SetInterviewCreator(calendlyInterviewAdapter{repo: interviewRepo})
	calendlyHandler.SetEntitlementEngine(entEngine)

	interviewHandler := interview.NewHandler(interviewRepo, authSvc)
	interviewHandler.SetEntitlementEngine(entEngine)

	var collabOpts []collab.HandlerOption
	if profileRepo != nil {
		collabOpts = append(collabOpts, collab.WithProfileStatusChecker(func(ctx context.Context, profileID string) (bool, bool, error) {
			p, err := profileRepo.ProfileByID(ctx, profileID)
			if err != nil {
				return false, false, err
			}
			if p == nil {
				return false, false, nil
			}
			return p.AccountStatus == "" || p.AccountStatus == "active", p.IsAnonymous, nil
		}))
	}
	collabHandler := collab.NewHandler(authSvc, collabInterviewAdapter{repo: interviewRepo}, collabOpts...)
	if rooms := collab.NewRoomStore(db); rooms != nil {
		collabHandler.SetRoomStore(rooms)
	}
	interviewHandler.SetDocumentRevoker(collabHandler)

	voicecloneRepo := voiceclone.NewRepository(db)
	voiceStorage, err := voiceclone.NewStorageFromEnv()
	if err != nil {
		return nil, fmt.Errorf("voice clone storage: %w", err)
	}
	if err := voiceclone.RecoverInterruptedWork(ctx, voicecloneRepo, voiceStorage); err != nil {
		return nil, fmt.Errorf("voice clone recovery: %w", err)
	}
	voicecloneHandler := voiceclone.NewHandlerWithContext(
		ctx,
		voicecloneRepo,
		authSvc,
		voiceclone.NewExternalClientFromEnv(),
		voiceStorage,
	)

	resumeHandler := resume.NewHandler(authSvc, resume.NewPythonParserClientFromEnv(), meteredOpenAIClient(aiGuard, "resume-ai"))
	jobsHub, err := openJobsSubsystem(
		db,
		cfg,
		authSvc,
		profileRepo,
		entEngine,
		mailSvc,
		meteredOpenAIClient(aiGuard, "jobs-ai"),
		hostedDraftSpendGuard,
		techskillsHandler,
	)
	if err != nil {
		voicecloneHandler.Close()
		return nil, err
	}
	calendlyHandler.SetLinkTargetVerifier(calendlyLinkOwnership{
		jobs:       jobsHub,
		interviews: interviewRepo,
	})
	billingHandler.SetHostedResumeDraftUsage(jobsHub.HostedResumeDraftUsage)
	profileHandler.SetAccountCloser(jobsAccountExport{Repository: profileRepo, jobs: jobsHub})

	return &collabCareerBundle{
		interviewHandler:  interviewHandler,
		collabHandler:     collabHandler,
		canvasHandler:     canvas.NewHandler(canvas.NewRepository(db), authSvc, canvas.WithDocumentEvictor(collabHandler.EvictDocument)),
		calendlyHandler:   calendlyHandler,
		voicecloneHandler: voicecloneHandler,
		resumeHandler:     resumeHandler,
		jobsHub:           jobsHub,
		companyHandler:    company.NewHandler(company.NewNotifierFromEnv(mailSvc), company.NewLeadStore(db)),
		unwind: func() {
			voicecloneHandler.Close()
		},
	}, nil
}

// BindRoomHub lets REST kick eject live relay peers, and lets the collab token
// minter read a live room's host, spectators and lock (collab.RoomAccessLookup)
// so view-only peers get read-only relay connections.
func (s *Service) BindRoomHub(ejector interview.RoomEjector) {
	if s == nil {
		return
	}
	if rooms, ok := ejector.(collab.RoomAccessLookup); ok && s.collab != nil {
		s.collab.SetRoomAccess(rooms)
	}
	if closer, ok := ejector.(collab.RoomCloser); ok && s.collab != nil {
		s.collab.SetRoomCloser(closer)
	}
	if events, ok := ejector.(roomEvents); ok && s.collab != nil {
		events.OnKick(s.collab.RoomKicked)
		events.OnBoardPolicy(s.collab.RoomPolicyChanged)
	}
	if s.interview == nil {
		return
	}
	s.interview.SetRoomEjector(ejector)
}

// roomEvents is the realtime hub's hook surface for the room records.
type roomEvents interface {
	OnKick(func(code, pid string))
	OnBoardPolicy(func(code, host string, locked bool))
}

// CollabRoomAdmission gates /ws joins for a room that is not an interview's
// by its board record.
func (s *Service) CollabRoomAdmission(
	ctx context.Context, roomCode, profileID string, claim bool,
) (owner, refusal string, err error) {
	if s == nil || s.collab == nil {
		return "", "", nil
	}
	return s.collab.RoomAdmission(ctx, roomCode, profileID, claim)
}

// SetCollabRelayRevokeURL tells the collab handler where the embedded relay
// listens, so a revocation reaches live connections at once.
func (s *Service) SetCollabRelayRevokeURL(url func() string) {
	if s != nil && s.collab != nil {
		s.collab.SetRelayRevokeURL(url)
	}
}

// InterviewRoomAdmission gates /ws joins for active interview rooms and names
// the interview's owner, who holds the room's host seat.
func (s *Service) InterviewRoomAdmission(
	ctx context.Context, roomCode, profileID string,
) (allowed bool, isInterview bool, owner string, err error) {
	if s == nil || s.interview == nil {
		return true, false, "", nil
	}
	return s.interview.AdmissionForRoom(ctx, roomCode, profileID)
}

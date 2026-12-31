//go:build ext_study_journal && !no_ext_study_journal && !no_learn

package app

import (
	"context"
	"net/http"

	extstudyjournal "github.com/LinearBits/linear-extensions/modules/study-journal/backend"
	sjmigrations "github.com/LinearBits/linear-extensions/modules/study-journal/backend/migrations"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/migrate"
)

func init() {
	migrate.RegisterModuleFS("study_journal", sjmigrations.FS())
	RegisterModule(ModuleSpec{
		Name:     "study-journal",
		Category: CategoryLearning,
		FlagDef: &featureflags.Definition{
			Key:            featureflags.Key(extstudyjournal.FeatureFlagKey),
			Label:          "Study Journal",
			Description:    "Enable the full-stack Study Journal extension across Studio, Search, Nav, and API.",
			DefaultEnabled: false,
		},
		Requires: []string{"learning"},
		Factory:  newStudyJournalModule,
	})
}

type studyJournalSessionAdapter struct {
	sessions SessionResolver
}

func (a studyJournalSessionAdapter) ViewerFromRequest(ctx context.Context, r *http.Request) (extcontract.Viewer, int, string) {
	if a.sessions == nil {
		return extcontract.Viewer{}, http.StatusServiceUnavailable, "authentication unavailable"
	}
	viewer, code, msg := a.sessions.ProfileFromRequest(ctx, r)
	if code != 0 {
		return extcontract.Viewer{}, code, msg
	}
	if viewer == nil {
		return extcontract.Viewer{}, 0, ""
	}
	return extcontract.Viewer{ID: viewer.ID, IsAnonymous: viewer.IsAnonymous}, 0, ""
}

type studyJournalEventAdapter struct {
	bus *domainevents.Bus
}

func (a studyJournalEventAdapter) SubscribeProblemVerified(subscriber string, fn func(context.Context, extcontract.ProblemVerifiedEvent)) {
	if a.bus == nil {
		return
	}
	domainevents.Subscribe(a.bus, domainevents.ProblemVerified, subscriber, func(ctx context.Context, ev domainevents.Event[domainevents.ProblemVerifiedPayload]) {
		fn(ctx, extcontract.ProblemVerifiedEvent{
			ProfileID: ev.ProfileID,
			ProblemID: ev.Payload.ProblemID,
			Language:  ev.Payload.Language,
		})
	})
}

func (a studyJournalEventAdapter) SubscribeLessonCompleted(subscriber string, fn func(context.Context, extcontract.LessonCompletedEvent)) {
	if a.bus == nil {
		return
	}
	domainevents.Subscribe(a.bus, domainevents.LessonCompleted, subscriber, func(ctx context.Context, ev domainevents.Event[domainevents.LessonCompletedPayload]) {
		fn(ctx, extcontract.LessonCompletedEvent{
			ProfileID: ev.ProfileID,
			LessonID:  ev.Payload.LessonID,
		})
	})
}

type studyJournalModule struct {
	*extstudyjournal.Handler
}

func (m *studyJournalModule) PrivacyPlan() privacy.Plan {
	scope, err := privacy.ExtensionScope(m.Name())
	if err != nil {
		panic(err)
	}
	plan := privacy.Plan{
		Owner: privacy.ExtensionOwner(m.Name()),
		Scope: scope,
	}
	for _, rule := range m.PrivacyTables() {
		plan.ErasureRules = append(plan.ErasureRules, privacy.ErasureRule{
			Table:    rule.Table,
			Column:   rule.OwnerColumn,
			Action:   privacy.ErasureAction(rule.Action),
			Optional: true,
		})
		if rule.ExportKey != "" && rule.ExportSQL != "" {
			plan.ExportQueries = append(plan.ExportQueries, privacy.ExportQuery{
				Key:      rule.ExportKey,
				Table:    rule.Table,
				Optional: true,
				SQL:      rule.ExportSQL,
			})
		}
	}
	return plan
}

func newStudyJournalModule(deps ModuleDeps) (Module, error) {
	gate := func(ctx context.Context, key string) bool {
		if key == extstudyjournal.FeatureFlagKey {
			return deps.Enabled(ctx)
		}
		return featureflags.Enabled(ctx, deps.Gate, featureflags.Key(key))
	}
	pool := deps.DB.Pool()
	var store extstudyjournal.Store
	if repo := extstudyjournal.NewRepository(pool); repo != nil {
		store = repo
	}
	var sessions extcontract.SessionAuth
	if deps.Sessions != nil {
		sessions = studyJournalSessionAdapter{sessions: deps.Sessions}
	}
	return &studyJournalModule{
		Handler: extstudyjournal.NewHandler(store, sessions, studyJournalEventAdapter{bus: deps.Events}, gate),
	}, nil
}

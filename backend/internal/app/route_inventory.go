package app

import (
	"net/http"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/career/resume"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/extstorage"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/notifications"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

// RouteInventory returns the route table of the core module catalog: what
// Register records on a Service with every optional module present and nothing
// behind it. It needs no database or secrets, because registering a core route
// binds a handler method to a pattern (dev-only authoring, when
// AUTHORING_ENABLED is set outside production, also recovers its journal). It
// is what the route table command prints and what the route policy tests read.
// The handlers must not be served.
//
// The dev-only authoring routes appear only where AUTHORING_ENABLED mounts
// them, and extension modules (/api/ext/*) only on a Service that built them;
// Service.Routes has both for a running deployment.
func RouteInventory() []httproute.Route {
	s := inventoryService()
	registry := httproute.NewRegistry(http.NewServeMux())
	registry.SetAccessGuard(serviceGuard(s))
	registry.TrackSources()
	s.mountRoutes(registry)
	return s.Routes()
}

// inventoryService is a Service with every optional module present and nothing
// behind any of them: enough to register the whole catalog, never to serve it.
func inventoryService() *Service {
	return &Service{
		clientError:     clienterror.NewHandler(nil, nil),
		reminders:       reminders.NewReminderHandler(nil, nil),
		engagementEmail: &reminders.EngagementEmailHandler{},
		dripUnsubscribe: &reminders.DripUnsubscribeHandler{},
		collab:          &collab.Handler{},
		platform:        &admin.Handler{},
		engagement:      &engagement.Handler{},
		youtubeStudio:   &youtubestudio.Handler{},
		resume:          &resume.Handler{},
		jobs:            newInventoryJobsBridge(),
		erp:             &erpbridge.Handler{},
		people:          people.NewHandler(nil, nil),
		notifications:   notifications.NewHandler(nil, nil),
		mcpHandler:      hostmcp.New(hostmcp.Deps{}),
		extStorage:      &extstorage.Handler{},
	}
}

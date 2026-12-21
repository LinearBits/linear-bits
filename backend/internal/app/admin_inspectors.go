package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
)

func (svc *Service) wireAdminInspectors() {
	svc.platform.SetExtensionModulesInspector(func(inspectCtx context.Context) []admin.ExtensionModuleStatus {
		statuses := svc.InspectModules(inspectCtx)
		out := make([]admin.ExtensionModuleStatus, len(statuses))
		for i, st := range statuses {
			out[i] = admin.ExtensionModuleStatus{
				Name:          st.Name,
				Category:      st.Category,
				RoutePrefix:   st.RoutePrefix,
				Flag:          st.Flag,
				Mounted:       st.Mounted,
				Enabled:       st.Enabled,
				SkipReason:    st.SkipReason,
				HasWorkers:    st.HasWorkers,
				HasHealth:     st.HasHealth,
				Healthy:       st.Healthy,
				HealthError:   st.HealthError,
				PrivacyTables: st.PrivacyTables,
				Requires:      st.Requires,
			}
		}
		return out
	})
	svc.platform.SetCoreModulesInspector(func() []admin.CoreModuleStatus {
		statuses := svc.InspectCoreModules()
		out := make([]admin.CoreModuleStatus, len(statuses))
		for i, st := range statuses {
			out[i] = admin.CoreModuleStatus(st)
		}
		return out
	})
	svc.platform.SetERPModulesInspector(func(inspectCtx context.Context) admin.ERPModulesSnapshot {
		if svc.erp == nil {
			return admin.ERPModulesSnapshot{Modules: []admin.ERPModuleStatus{}}
		}
		st := svc.erp.Status(inspectCtx)
		mods := make([]admin.ERPModuleStatus, len(st.Modules))
		for i, m := range st.Modules {
			mods[i] = admin.ERPModuleStatus{
				ID:               m.ID,
				Suite:            m.Suite,
				Title:            m.Title,
				Description:      m.Description,
				Version:          m.Version,
				Core:             m.Core,
				EnabledByDefault: m.EnabledByDefault,
				CatalogStatus:    m.CatalogStatus,
				DependsOn:        m.DependsOn,
				Routes:           m.Routes,
				PublicRoutes:     m.PublicRoutes,
				EntityCount:      m.EntityCount,
				FunctionCount:    m.FunctionCount,
			}
		}
		return admin.ERPModulesSnapshot{
			Mounted: st.Mounted,
			Healthy: st.Healthy,
			Modules: mods,
		}
	})
}

package app

import (
	"context"

	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type aiCoachMCPAdapter struct {
	svc *hostmcp.Service
}

func (a aiCoachMCPAdapter) CoachTools(ctx context.Context, owner *identitykit.Profile) ([]learning.LearningAIMCPTool, error) {
	if a.svc == nil {
		return nil, nil
	}
	specs, err := a.svc.CoachToolCatalog(ctx, owner)
	if err != nil {
		return nil, err
	}
	out := make([]learning.LearningAIMCPTool, 0, len(specs))
	for _, s := range specs {
		out = append(out, learning.LearningAIMCPTool{
			QualifiedName: s.QualifiedName,
			Source:        s.Source,
			ServerName:    s.ServerName,
			Name:          s.Name,
			Description:   s.Description,
			InputSchema:   s.InputSchema,
			ReadOnly:      s.ReadOnly,
			Destructive:   s.Destructive,
		})
	}
	return out, nil
}

func (a aiCoachMCPAdapter) ExecuteCoachTool(ctx context.Context, owner *identitykit.Profile, source, name string, args map[string]any, confirmed bool) (learning.LearningAIMCPCallResult, error) {
	res, err := a.svc.ExecuteCoachTool(ctx, owner, source, name, args, confirmed)
	if err != nil {
		return learning.LearningAIMCPCallResult{}, err
	}
	return learning.LearningAIMCPCallResult{
		RequiresConfirmation: res.RequiresConfirmation,
		ServerName:           res.ServerName,
		Text:                 res.Text,
		Output:               res.Output,
		IsError:              res.IsError,
	}, nil
}

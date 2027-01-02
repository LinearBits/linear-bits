//go:build !no_learn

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
	if a.svc == nil {
		return learning.LearningAIMCPCallResult{}, nil
	}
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

func (a aiCoachMCPAdapter) CoachResources(ctx context.Context, owner *identitykit.Profile) ([]learning.LearningAIMCPResource, error) {
	if a.svc == nil {
		return nil, nil
	}
	specs, err := a.svc.CoachResourceCatalog(ctx, owner)
	if err != nil {
		return nil, err
	}
	out := make([]learning.LearningAIMCPResource, 0, len(specs))
	for _, r := range specs {
		out = append(out, learning.LearningAIMCPResource{
			Source:      r.Source,
			ServerName:  r.ServerName,
			URI:         r.URI,
			IsTemplate:  r.IsTemplate,
			Name:        r.Name,
			Title:       r.Title,
			Description: r.Description,
			MIMEType:    r.MIMEType,
		})
	}
	return out, nil
}

func (a aiCoachMCPAdapter) ReadCoachResource(ctx context.Context, owner *identitykit.Profile, source, uri string, confirmed bool) (learning.LearningAIMCPCallResult, error) {
	if a.svc == nil {
		return learning.LearningAIMCPCallResult{}, nil
	}
	res, err := a.svc.ReadCoachResource(ctx, owner, source, uri, confirmed)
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

func (a aiCoachMCPAdapter) CoachPrompts(ctx context.Context, owner *identitykit.Profile) ([]learning.LearningAIMCPPrompt, error) {
	if a.svc == nil {
		return nil, nil
	}
	specs, err := a.svc.CoachPromptCatalog(ctx, owner)
	if err != nil {
		return nil, err
	}
	out := make([]learning.LearningAIMCPPrompt, 0, len(specs))
	for _, pr := range specs {
		args := make([]learning.LearningAIMCPPromptArg, 0, len(pr.Arguments))
		for _, arg := range pr.Arguments {
			args = append(args, learning.LearningAIMCPPromptArg{
				Name:        arg.Name,
				Description: arg.Description,
				Required:    arg.Required,
			})
		}
		out = append(out, learning.LearningAIMCPPrompt{
			Source:      pr.Source,
			ServerName:  pr.ServerName,
			Name:        pr.Name,
			Title:       pr.Title,
			Description: pr.Description,
			Arguments:   args,
		})
	}
	return out, nil
}

func (a aiCoachMCPAdapter) GetCoachPrompt(ctx context.Context, owner *identitykit.Profile, source, name string, args map[string]string) (string, error) {
	if a.svc == nil {
		return "", nil
	}
	return a.svc.GetCoachPrompt(ctx, owner, source, name, args)
}

func (a aiCoachMCPAdapter) CoachExternalServers(ctx context.Context, owner *identitykit.Profile) ([]learning.LearningAIMCPExternalServer, error) {
	if a.svc == nil {
		return nil, nil
	}
	servers, err := a.svc.CoachExternalServers(ctx, owner)
	if err != nil {
		return nil, err
	}
	out := make([]learning.LearningAIMCPExternalServer, 0, len(servers))
	for _, srv := range servers {
		out = append(out, learning.LearningAIMCPExternalServer{
			ID:            srv.ID,
			Name:          srv.Name,
			Status:        srv.Status,
			ToolCount:     srv.ToolCount,
			ResourceCount: srv.ResourceCount,
			PromptCount:   srv.PromptCount,
		})
	}
	return out, nil
}

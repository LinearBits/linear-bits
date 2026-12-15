package learning

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// ContentGradeKeyBridge adapts content.GradeKeyLoader to CheckpointGradeKeyLoader.
type ContentGradeKeyBridge struct {
	Loader *content.GradeKeyLoader
}

func (b ContentGradeKeyBridge) LoadPublishedGradeKey(ctx context.Context, p *identitykit.Profile, id string) (*CheckpointGradeKey, error) {
	if b.Loader == nil {
		return nil, nil
	}
	key, err := b.Loader.LoadPublishedGradeKey(ctx, p, id)
	if err != nil {
		if errors.Is(err, content.ErrGradeKeyLocked) {
			return nil, ErrCheckpointLocked
		}
		return nil, err
	}
	if key == nil {
		return nil, nil
	}
	return &CheckpointGradeKey{
		ID:                      key.ID,
		PassPct:                 key.PassPct,
		ContentVersion:          key.ContentVersion,
		CorrectChoiceByQuestion: key.CorrectChoiceByQuestion,
		QuestionIDs:             key.QuestionIDs,
		DrawQuestionIDs:         key.DrawQuestionIDs,
		ChoiceIDsByQuestion:     key.ChoiceIDsByQuestion,
	}, nil
}

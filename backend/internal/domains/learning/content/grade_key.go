package content

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// ErrGradeKeyLocked means the checkpoint's item is paywalled for the caller.
var ErrGradeKeyLocked = errors.New("checkpoint locked")

// GradeKey is the server-side answer key for a published checkpoint (no public JSON tags).
type GradeKey struct {
	ID             string
	PassPct        int
	ContentVersion string
	// QuestionID → correct choice ID.
	CorrectChoiceByQuestion map[string]string
	QuestionIDs             []string
	// DrawQuestionIDs is the server-selected draw a checkpoint is judged on.
	// Empty when the checkpoint has no draw or the draw is the whole bank.
	DrawQuestionIDs []string
	// QuestionID → every choice ID the checkpoint offers, as served. An answer
	// naming an ID outside this list came from a payload that no longer exists.
	ChoiceIDsByQuestion map[string][]string
}

// GradeKeyFromItem builds a grade key from a content item's lesson_body. It
// reads the same checkpointFromItem the public payload is cut from, so the
// choice ids and content version the key expects are exactly the ones served.
func GradeKeyFromItem(item *ContentItem) (*GradeKey, bool) {
	return gradeKeyFromItemForViewer(item, "")
}

func gradeKeyFromItemForViewer(item *ContentItem, viewerID string) (*GradeKey, bool) {
	cp, ok := checkpointFromItem(item)
	if !ok || cp == nil {
		return nil, false
	}
	correct := make(map[string]string, len(cp.Questions))
	choiceIDs := make(map[string][]string, len(cp.Questions))
	ids := make([]string, 0, len(cp.Questions))
	for _, q := range cp.Questions {
		ids = append(ids, q.ID)
		offered := make([]string, 0, len(q.Choices))
		for _, c := range q.Choices {
			offered = append(offered, c.ID)
			if c.IsCorrect {
				if _, set := correct[q.ID]; !set {
					correct[q.ID] = c.ID
				}
			}
		}
		choiceIDs[q.ID] = offered
	}
	if len(correct) != len(cp.Questions) {
		return nil, false
	}
	var draw []string
	if cp.DrawCount != nil && *cp.DrawCount > 0 && *cp.DrawCount < len(ids) {
		order := checkpointQuestionOrder(cp, viewerID)
		for _, index := range order[:*cp.DrawCount] {
			draw = append(draw, cp.Questions[index].ID)
		}
	}
	return &GradeKey{
		DrawQuestionIDs:         draw,
		ID:                      cp.ID,
		PassPct:                 cp.PassPct,
		ContentVersion:          cp.ContentVersion,
		CorrectChoiceByQuestion: correct,
		QuestionIDs:             ids,
		ChoiceIDsByQuestion:     choiceIDs,
	}, true
}

// ItemGate reports whether the catalog paywall hides an item from a profile.
type ItemGate interface {
	ItemLockedForProfile(ctx context.Context, p *identitykit.Profile, item *ContentItem) bool
}

// GradeKeyLoader loads published checkpoint answer keys for server-side grading.
type GradeKeyLoader struct {
	Repo interface {
		PublicContentItemByID(ctx context.Context, id string) (*ContentItem, error)
	}
	Gate ItemGate
}

// GradeKeyOption configures optional dependencies on a GradeKeyLoader.
type GradeKeyOption func(*GradeKeyLoader)

// WithGradeKeyItemGate makes grading honour the same paywall the item read path applies.
func WithGradeKeyItemGate(gate ItemGate) GradeKeyOption {
	return func(l *GradeKeyLoader) {
		l.Gate = gate
	}
}

func NewGradeKeyLoader(repo interface {
	PublicContentItemByID(ctx context.Context, id string) (*ContentItem, error)
}, opts ...GradeKeyOption) *GradeKeyLoader {
	l := &GradeKeyLoader{Repo: repo}
	for _, opt := range opts {
		if opt != nil {
			opt(l)
		}
	}
	return l
}

func (l *GradeKeyLoader) LoadPublishedGradeKey(ctx context.Context, p *identitykit.Profile, id string) (*GradeKey, error) {
	id = strings.TrimSpace(id)
	if id == "" || l == nil || l.Repo == nil {
		return nil, nil
	}
	item, err := l.Repo.PublicContentItemByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if !isPublicContentItem(item) {
		return nil, nil
	}
	if l.Gate != nil && l.Gate.ItemLockedForProfile(ctx, p, item) {
		return nil, ErrGradeKeyLocked
	}
	viewerID := ""
	if p != nil {
		viewerID = p.ID
	}
	key, ok := gradeKeyFromItemForViewer(item, viewerID)
	if !ok {
		return nil, nil
	}
	return key, nil
}

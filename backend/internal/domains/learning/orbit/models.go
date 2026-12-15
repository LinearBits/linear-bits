package orbit

import (
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

// Entity kinds an orbit may hang off. Mirrors the CHECK constraint in
// migrations 243 and 320: adding one is a migration plus a line here.
const (
	EntityItem         = "item"
	EntityMemoryRoom   = "memory_room"
	EntityPlanTemplate = "plan_template"
	EntityTopic        = "topic"
	EntityCourse       = "course"
	EntityScene        = "scene"
	// EntityArticle is an Articles Studio piece, keyed by its slug.
	EntityArticle = "article"
)

var entityTypes = map[string]bool{
	EntityItem:         true,
	EntityMemoryRoom:   true,
	EntityPlanTemplate: true,
	EntityTopic:        true,
	EntityCourse:       true,
	EntityScene:        true,
	EntityArticle:      true,
}

// commentsOnly are the entities whose orbit is a conversation, not a vote. A
// recall vote grades a mental picture; a study plan, an article, a course or a
// topic has none to grade. Mirrors orbitOffersReactions in
// web/src/lib/orbit/reactions.ts — the two lists move together.
var commentsOnly = map[string]bool{
	EntityPlanTemplate: true,
	EntityArticle:      true,
	EntityCourse:       true,
	EntityTopic:        true,
}

// OffersReactions reports whether an entity's orbit takes recall votes.
func OffersReactions(entityType string) bool { return !commentsOnly[entityType] }

// The recall votes, innermost shell first. Clicks (locks-in) is the ground
// state; Fuzzy (hard-to-picture) is the outermost shell. Same three keys as
// content_reactions.
const (
	ReactionLocksIn       = "locks-in"
	ReactionOverTheTop    = "over-the-top"
	ReactionHardToPicture = "hard-to-picture"
)

// ReactionOrder is the shell order the client renders, innermost first.
var ReactionOrder = []string{ReactionLocksIn, ReactionOverTheTop, ReactionHardToPicture}

var reactionSet = map[string]bool{
	ReactionLocksIn:       true,
	ReactionOverTheTop:    true,
	ReactionHardToPicture: true,
}

const (
	maxEntityIDLen = 200
	// MaxCommentChars matches orbit_comments.body's CHECK; the handler clips
	// before the column can reject, so a client that miscounts a grapheme
	// still posts.
	MaxCommentChars = 280
	// electronsPerShell caps the faces returned per shell; the rest is a count.
	electronsPerShell = 24
	// excerptChars is how much of a reactor's latest comment rides along on
	// their electron for the hover card.
	excerptChars        = 120
	defaultCommentsPage = 20
	maxCommentsPage     = 50
	maxRequestBody      = 16 << 10
	// A real person does not post more than this in the window; a script does.
	commentBudget       = 20
	commentBudgetWindow = 10 * time.Minute
)

// ErrNotFound is returned by the store for a comment that does not exist, is
// deleted, or belongs to someone else when ownership was required.
var ErrNotFound = errors.New("orbit: not found")

// ErrCommentBudget refuses a comment past the author's commentBudget.
var ErrCommentBudget = errors.New("orbit: comment budget spent")

// Author is the public identity beside a comment or on an electron. The face
// renders from AvatarSeed on the client; there is no image URL to leak.
type Author struct {
	ProfileID   string `json:"profileId"`
	DisplayName string `json:"displayName"`
	AvatarSeed  string `json:"avatarSeed"`
}

// LevelCount is one shell's population.
type LevelCount struct {
	Reaction string `json:"reaction"`
	Count    int    `json:"count"`
}

// Electron is one person on one shell.
type Electron struct {
	ProfileID   string    `json:"profileId"`
	DisplayName string    `json:"displayName"`
	AvatarSeed  string    `json:"avatarSeed"`
	Reaction    string    `json:"reaction"`
	ReactedAt   time.Time `json:"reactedAt"`
	// The reactor's latest live comment on this entity, if any.
	CommentID string `json:"commentId,omitempty"`
	Excerpt   string `json:"excerpt,omitempty"`
}

// Comment is one remark beneath the atom.
type Comment struct {
	ID         string `json:"id"`
	EntityType string `json:"entityType"`
	EntityID   string `json:"entityId"`
	// Nil once the author's account is gone; the client shows "Former learner".
	Author    *Author    `json:"author"`
	Reaction  string     `json:"reaction,omitempty"`
	Body      string     `json:"body"`
	CreatedAt time.Time  `json:"createdAt"`
	EditedAt  *time.Time `json:"editedAt,omitempty"`
	// Mine is stamped per viewer by the handler, never stored.
	Mine bool `json:"mine"`

	authorID string
}

// Snapshot is everything the atom and its thread need in one read.
type Snapshot struct {
	EntityType string       `json:"entityType"`
	EntityID   string       `json:"entityId"`
	Levels     []LevelCount `json:"levels"`
	Electrons  []Electron   `json:"electrons"`
	// Overflow counts the reactors per shell beyond the electrons returned.
	Overflow map[string]int `json:"overflow"`
	// Mine is the viewer's own reaction, or null.
	Mine         *string    `json:"mine"`
	Comments     []Comment  `json:"comments"`
	NextBefore   *time.Time `json:"nextBefore,omitempty"`
	NextBeforeID string     `json:"nextBeforeId,omitempty"`
	CommentCount int        `json:"commentCount"`
	// CanModerate tells the client whether to offer delete on others' comments.
	CanModerate bool `json:"canModerate"`
}

// stripNUL removes NUL bytes: Postgres text columns reject them outright.
func stripNUL(s string) string {
	if !strings.ContainsRune(s, 0) {
		return s
	}
	return strings.ReplaceAll(s, "\x00", "")
}

func clipRunes(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	runes := []rune(s)
	return strings.TrimSpace(string(runes[:max]))
}

// normalizeEntity validates the two path segments that address an orbit.
func normalizeEntity(entityType, entityID string) (string, string, error) {
	kind := strings.ToLower(strings.TrimSpace(entityType))
	if !entityTypes[kind] {
		return "", "", errors.New("unknown entity type")
	}
	id := stripNUL(strings.TrimSpace(entityID))
	// Postgres rejects invalid UTF-8 in a text parameter, so without this a
	// %FF in the path was a 500 any guest could produce.
	if !utf8.ValidString(id) {
		return "", "", errors.New("invalid entity id")
	}
	if id == "" {
		return "", "", errors.New("entity id required")
	}
	if len(id) > maxEntityIDLen {
		return "", "", errors.New("entity id too long")
	}
	// Items and memory rooms are keyed by catalog item id: a retired twin's
	// thread moved to its canonical item (migration 375), so it reads and posts
	// there.
	if kind == EntityItem || kind == EntityMemoryRoom {
		id = itemalias.Canonical(id)
	}
	return kind, id, nil
}

func normalizeReaction(raw string) (string, bool) {
	reaction := strings.ToLower(strings.TrimSpace(raw))
	return reaction, reactionSet[reaction]
}

// normalizeBody trims, drops NULs and clips to MaxCommentChars. Clip rather
// than reject: the client counts the same cap, so a difference is a grapheme
// disagreement, not an attempt to post an essay.
func normalizeBody(raw string) (string, bool) {
	body := strings.TrimSpace(stripNUL(raw))
	if body == "" {
		return "", false
	}
	return clipRunes(body, MaxCommentChars), true
}

// levels returns every shell in render order, zero counts included, so the
// client never has to know the vocabulary to draw three rings.
func levels(counts map[string]int) []LevelCount {
	out := make([]LevelCount, 0, len(ReactionOrder))
	for _, reaction := range ReactionOrder {
		out = append(out, LevelCount{Reaction: reaction, Count: counts[reaction]})
	}
	return out
}

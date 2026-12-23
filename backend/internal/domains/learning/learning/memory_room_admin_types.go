package learning

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/pgtext"
)

const maxMemoryRoomAdminBody = 32 << 10

var errMemoryRoomOverrideConflict = errors.New("memory room overrides changed; reload and try again")

// memoryRoomOverrideRow is the store-agnostic shape a MemoryRoomOverrideStore
// hands back, independent of the sqlc-generated row type.
type memoryRoomOverrideRow struct {
	ItemID          string
	RoomID          string
	PublishStatus   string
	StatusNote      *string
	StatusChangedAt time.Time
	Hidden          bool
	IsDefault       bool
	SortOrder       *int
	Version         int64
	UpdatedAt       time.Time
	UpdatedByID     *string
	UpdatedByEmail  *string
}

// The publication lifecycle an (item, room) pair moves through. A room with no
// override row at all is published — art that reaches the catalog is live by
// default, so an operator only ever records a departure from that.
const (
	memoryRoomPublished   = "published"
	memoryRoomInReview    = "in_review"
	memoryRoomUnpublished = "unpublished"
)

func validMemoryRoomPublishStatus(status string) bool {
	switch status {
	case memoryRoomPublished, memoryRoomInReview, memoryRoomUnpublished:
		return true
	}
	return false
}

// memoryRoomHiddenFor is the one place learner visibility is derived from the
// lifecycle. UpsertMemoryRoomOverride computes the stored `hidden` column the
// same way in SQL; this mirror exists for the in-memory stores used by tests.
func memoryRoomHiddenFor(status string) bool { return status != memoryRoomPublished }

// validMemoryRoomItemID bounds a staff route's {itemId} to 1-200 characters
// Postgres can store: the mux hands NUL and invalid UTF-8 through decoded,
// and either reached the text parameter as a 500.
func validMemoryRoomItemID(itemID string) bool {
	n := utf8.RuneCountInString(itemID)
	return n > 0 && n <= 200 && utf8.ValidString(itemID) && !strings.ContainsRune(itemID, 0)
}

// memoryRoomAuditContext mirrors memorySceneAuditContext's fields. Kept as its
// own type (rather than reused across features) so the memory-room admin
// surface can evolve independently of the Scene Book's.
type memoryRoomAuditContext struct {
	ActorProfileID string
	ActorEmail     string
	ActorRole      string
	IP             string
	UserAgent      string
	RequestID      string
	Reason         string
}

type memoryRoomOverrideWrite struct {
	RoomID string `json:"roomId"`
	// PublishStatus is the room's lifecycle state; empty means published (see
	// normalizeMemoryRoomWrites). The stored hidden column is derived from it.
	PublishStatus   string  `json:"publishStatus"`
	StatusNote      *string `json:"statusNote"`
	IsDefault       bool    `json:"isDefault"`
	SortOrder       *int    `json:"sortOrder"`
	ExpectedVersion int64   `json:"expectedVersion"`
}

// normalizeMemoryRoomWrites cleans each status note and gives a write without
// a status an explicit published one, so everything past validation deals in
// one vocabulary.
func normalizeMemoryRoomWrites(rooms []memoryRoomOverrideWrite) {
	for i := range rooms {
		if note := rooms[i].StatusNote; note != nil {
			*note = pgtext.Text(*note)
		}
		if rooms[i].PublishStatus == "" {
			rooms[i].PublishStatus = memoryRoomPublished
		}
	}
}

// memoryRoomStatusRequest is the body of the per-room transition route: one
// room, one decision, one reason. The whole-gallery PUT can express the same
// change, but the review desk acts on a single room it did not load a full
// draft for.
type memoryRoomStatusRequest struct {
	PublishStatus   string  `json:"publishStatus"`
	StatusNote      *string `json:"statusNote"`
	Reason          string  `json:"reason"`
	ExpectedVersion int64   `json:"expectedVersion"`
}

type memoryRoomOverridesWriteRequest struct {
	Rooms  []memoryRoomOverrideWrite `json:"rooms"`
	Reason string                    `json:"reason"`
}

// memoryRoomOverridesResetRequest is the DELETE body. ExpectedVersions names
// every override row the operator saw for the item (roomId -> version); a
// reset is refused when the item's rows no longer match it exactly, so a stale
// panel cannot wipe another operator's newer change.
type memoryRoomOverridesResetRequest struct {
	Reason           string           `json:"reason"`
	ExpectedVersions map[string]int64 `json:"expectedVersions"`
}

// MemoryRoomOverrideStore is the persistence surface for admin display
// overrides over the client-derived Memory Room gallery.
type MemoryRoomOverrideStore interface {
	ListMemoryRoomOverrides(ctx context.Context) ([]memoryRoomOverrideRow, error)
	PutMemoryRoomOverrides(
		ctx context.Context,
		itemID string,
		rooms []memoryRoomOverrideWrite,
		audit memoryRoomAuditContext,
	) ([]memoryRoomOverrideRow, error)
	UpdateMemoryRoomPublishStatus(
		ctx context.Context,
		itemID string,
		roomID string,
		req memoryRoomStatusRequest,
		audit memoryRoomAuditContext,
	) (memoryRoomOverrideRow, error)
	DeleteMemoryRoomOverrides(
		ctx context.Context,
		itemID string,
		expectedVersions map[string]int64,
		audit memoryRoomAuditContext,
	) error
}

type adminMemoryRoomOverride struct {
	ItemID          string  `json:"itemId"`
	RoomID          string  `json:"roomId"`
	PublishStatus   string  `json:"publishStatus"`
	StatusNote      *string `json:"statusNote"`
	StatusChangedAt string  `json:"statusChangedAt"`
	Hidden          bool    `json:"hidden"`
	IsDefault       bool    `json:"isDefault"`
	SortOrder       *int    `json:"sortOrder"`
	Version         int64   `json:"version"`
	UpdatedAt       string  `json:"updatedAt"`
	UpdatedBy       *string `json:"updatedBy"`
}

func adminMemoryRoomOverrideFromRow(row memoryRoomOverrideRow) adminMemoryRoomOverride {
	updatedBy := row.UpdatedByEmail
	if updatedBy == nil {
		updatedBy = row.UpdatedByID
	}
	return adminMemoryRoomOverride{
		ItemID: row.ItemID, RoomID: row.RoomID,
		PublishStatus: row.PublishStatus, StatusNote: row.StatusNote,
		StatusChangedAt: row.StatusChangedAt.UTC().Format(time.RFC3339),
		Hidden:          row.Hidden, IsDefault: row.IsDefault,
		SortOrder: row.SortOrder, Version: row.Version,
		UpdatedAt: row.UpdatedAt.UTC().Format(time.RFC3339), UpdatedBy: updatedBy,
	}
}

// The learner-facing mirror carries publishStatus alongside hidden, but
// visibility keeps flowing through `hidden`: clients deployed before the review
// desk shipped read only that field, and the two can never disagree.
// statusNote is deliberately absent — operator notes are internal.
type publicMemoryRoomOverride struct {
	ItemID        string `json:"itemId"`
	RoomID        string `json:"roomId"`
	PublishStatus string `json:"publishStatus"`
	Hidden        bool   `json:"hidden"`
	IsDefault     bool   `json:"isDefault"`
	SortOrder     *int   `json:"sortOrder"`
}

func publicMemoryRoomOverrideFromRow(row memoryRoomOverrideRow) publicMemoryRoomOverride {
	return publicMemoryRoomOverride{
		ItemID: row.ItemID, RoomID: row.RoomID, PublishStatus: row.PublishStatus,
		Hidden: row.Hidden, IsDefault: row.IsDefault, SortOrder: row.SortOrder,
	}
}

func validateMemoryRoomOverridesWrite(itemID string, body memoryRoomOverridesWriteRequest) error {
	if !validMemoryRoomItemID(itemID) {
		return errors.New("invalid itemId")
	}
	if len(body.Rooms) == 0 {
		return errors.New("rooms is required")
	}
	if n := utf8.RuneCountInString(body.Reason); n < 3 || n > 500 {
		return errors.New("reason must be 3-500 characters")
	}
	seen := make(map[string]bool, len(body.Rooms))
	defaults := 0
	for i := range body.Rooms {
		room := body.Rooms[i]
		if !memoryRoomIDPattern.MatchString(room.RoomID) {
			return fmt.Errorf("room %q roomId must be a slug of 1 to 80 characters", room.RoomID)
		}
		if seen[room.RoomID] {
			return fmt.Errorf("duplicate room %q", room.RoomID)
		}
		seen[room.RoomID] = true
		if room.ExpectedVersion < 0 {
			return fmt.Errorf("room %q expectedVersion must be >= 0", room.RoomID)
		}
		// sort_order is a Postgres integer; pgInt4Ptr truncates to int32, so a
		// larger value would silently wrap instead of failing.
		if room.SortOrder != nil && (*room.SortOrder < 0 || *room.SortOrder > math.MaxInt32) {
			return fmt.Errorf("room %q sortOrder must be between 0 and %d", room.RoomID, math.MaxInt32)
		}
		if !validMemoryRoomPublishStatus(room.PublishStatus) {
			return fmt.Errorf(
				"room %q publishStatus must be published, in_review, or unpublished", room.RoomID,
			)
		}
		if err := validateMemoryRoomStatusNote(room.StatusNote); err != nil {
			return fmt.Errorf("room %q %s", room.RoomID, err.Error())
		}
		if room.IsDefault {
			// The database rejects this too (see
			// memory_room_overrides_default_is_published_check); catching it here
			// turns a 500 into a message naming the room.
			if room.PublishStatus != memoryRoomPublished {
				return fmt.Errorf("room %q cannot be the default while it is not published", room.RoomID)
			}
			defaults++
		}
	}
	if defaults > 1 {
		return errors.New("only one room may be the default")
	}
	return nil
}

func validateMemoryRoomStatusNote(note *string) error {
	if note == nil {
		return nil
	}
	if n := utf8.RuneCountInString(strings.TrimSpace(*note)); n == 0 || n > 500 {
		return errors.New("statusNote must be 1-500 characters when present")
	}
	return nil
}

func validateMemoryRoomOverridesReset(body memoryRoomOverridesResetRequest) error {
	if n := utf8.RuneCountInString(body.Reason); n < 3 || n > 500 {
		return errors.New("reason must be 3-500 characters")
	}
	for roomID, version := range body.ExpectedVersions {
		if !memoryRoomIDPattern.MatchString(roomID) {
			return fmt.Errorf("room %q roomId must be a slug of 1 to 80 characters", roomID)
		}
		if version < 1 {
			return fmt.Errorf("room %q expectedVersion must be >= 1", roomID)
		}
	}
	return nil
}

// memoryRoomResetDrifted reports whether the item's current override rows
// differ from the versions the operator reset against: a row changed, a row
// appeared, or an expected row is gone.
func memoryRoomResetDrifted(current []memoryRoomOverrideRow, expected map[string]int64) bool {
	if len(current) != len(expected) {
		return true
	}
	for _, row := range current {
		if version, ok := expected[row.RoomID]; !ok || version != row.Version {
			return true
		}
	}
	return false
}

func validateMemoryRoomStatusRequest(
	itemID string,
	roomID string,
	body memoryRoomStatusRequest,
) error {
	if !validMemoryRoomItemID(itemID) {
		return errors.New("invalid itemId")
	}
	if !memoryRoomIDPattern.MatchString(roomID) {
		return errors.New("roomId must be a slug of 1 to 80 characters")
	}
	if !validMemoryRoomPublishStatus(body.PublishStatus) {
		return errors.New("publishStatus must be published, in_review, or unpublished")
	}
	if err := validateMemoryRoomStatusNote(body.StatusNote); err != nil {
		return err
	}
	if n := utf8.RuneCountInString(body.Reason); n < 3 || n > 500 {
		return errors.New("reason must be 3-500 characters")
	}
	if body.ExpectedVersion < 0 {
		return errors.New("expectedVersion must be >= 0")
	}
	return nil
}

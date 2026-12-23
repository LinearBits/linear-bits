package interview

import "time"

type guestInterviewResponse struct {
	ID           string  `json:"id"`
	Title        string  `json:"title"`
	Purpose      string  `json:"purpose"`
	Status       string  `json:"status"`
	CanvasLocked bool    `json:"canvasLocked"`
	RoomCode     *string `json:"roomCode"`
}

type interviewArchivedResponse struct {
	ID         string     `json:"id"`
	Archived   bool       `json:"archived"`
	ArchivedAt *time.Time `json:"archivedAt"`
}

type interviewDeletedResponse struct {
	ID      string `json:"id"`
	Deleted bool   `json:"deleted"`
}

type interviewConflictResponse struct {
	Error     string    `json:"error"`
	UpdatedAt time.Time `json:"updatedAt"`
}

package calendly

import "time"

type adminBookingsResponse struct {
	Rows  []AdminBooking `json:"rows"`
	Total int            `json:"total"`
}

type adminEventTypesResponse struct {
	Rows  []AdminEventType `json:"rows"`
	Total int              `json:"total"`
}

type adminEventTypeResponse struct {
	EventType *AdminEventType `json:"eventType"`
}

type adminBookingResponse struct {
	Booking *AdminBooking `json:"booking"`
}

type eventTypesResponse struct {
	EventTypes []EventType `json:"eventTypes"`
}

type eventTypeResponse struct {
	EventType *EventType `json:"eventType"`
}

type publicEventTypeResponse struct {
	EventType PublicEventType `json:"eventType"`
}

type overrideResponse struct {
	Override *Override `json:"override"`
}

type deletedResponse struct {
	Deleted bool `json:"deleted"`
}

type canceledResponse struct {
	Canceled bool `json:"canceled"`
}

type statusResponse struct {
	Status string `json:"status"`
}

type ownerBookingsResponse struct {
	Bookings []ownerBookingResponse `json:"bookings"`
	HasMore  bool                   `json:"hasMore"`
}

type ownerBookingEnvelope struct {
	Booking ownerBookingResponse `json:"booking"`
}

type publicBookingItem struct {
	ID          string    `json:"id"`
	StartsAt    time.Time `json:"startsAt"`
	EndsAt      time.Time `json:"endsAt"`
	ManageToken string    `json:"manageToken"`
	Location    string    `json:"location"`
}

type publicBookingResponse struct {
	Booking publicBookingItem `json:"booking"`
}

type manageBookingItem struct {
	ID              string    `json:"id"`
	Status          string    `json:"status"`
	StartsAt        time.Time `json:"startsAt"`
	EndsAt          time.Time `json:"endsAt"`
	InviteeName     string    `json:"inviteeName"`
	InviteeEmail    string    `json:"inviteeEmail"`
	InviteeNotes    string    `json:"inviteeNotes"`
	InviteeTimezone string    `json:"inviteeTimezone"`
	ManageToken     string    `json:"manageToken"`
}

type manageBookingResponse struct {
	CanReschedule bool              `json:"canReschedule"`
	Booking       manageBookingItem `json:"booking"`
	EventType     *PublicEventType  `json:"eventType,omitempty"`
}

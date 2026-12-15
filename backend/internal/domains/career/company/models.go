package company

// ServiceStatus mirrors the frontend union: what stage a service is at.
type ServiceStatus string

const (
	StatusLive ServiceStatus = "live"
	StatusFree ServiceStatus = "free"
	StatusSoon ServiceStatus = "soon"
)

// Service is a single offering in the company overview.
type Service struct {
	ID      string        `json:"id"`
	Name    string        `json:"name"`
	Tagline string        `json:"tagline"`
	Status  ServiceStatus `json:"status"`
}

// Overview is the public company snapshot returned by GET /api/company/overview.
type Overview struct {
	Name     string    `json:"name"`
	Tagline  string    `json:"tagline"`
	Mission  string    `json:"mission"`
	Services []Service `json:"services"`
	// Source tells clients this snapshot is code-owned, not loaded from CMS/DB.
	Source string `json:"source"`
}

// ContactInput is the JSON body accepted by POST /api/company/contact.
type ContactInput struct {
	Name    string `json:"name"`
	Email   string `json:"email"`
	Message string `json:"message"`
	Topic   string `json:"topic,omitempty"`
}

// ContactResult is returned on a successful submission.
type ContactResult struct {
	OK bool   `json:"ok"`
	ID string `json:"id,omitempty"`
}

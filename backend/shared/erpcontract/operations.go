package erpcontract

import (
	"context"
	"time"
)

// OperationsPort is a Runtime that reports what needs an operator. The host
// asks for it with a type assertion: a runtime without it is not watched.
type OperationsPort interface {
	Operations(ctx context.Context) OperationsSnapshot
}

// OperationsSnapshot is the work of every workspace that has stopped and stays
// stopped until a person acts.
type OperationsSnapshot struct {
	// DeadLetters are events whose follow-up kept failing: the document is
	// saved, but what should have happened next did not.
	DeadLetters OperationsBacklog `json:"deadLetters"`
	// JournalRequests are journals the ledger has refused for over an hour.
	JournalRequests OperationsBacklog `json:"journalRequests"`
	// FailedJobs are scheduled jobs whose last run failed again when retried.
	FailedJobs OperationsBacklog `json:"failedJobs"`
	// OldestEventSeconds is the age of the oldest event not delivered yet.
	OldestEventSeconds float64 `json:"oldestEventSeconds"`
	// AuditRowsLost counts, on this server since it started, the audit rows
	// that could not be written.
	AuditRowsLost int64 `json:"auditRowsLost"`
	// Backup is the newest good backup that reported to this database.
	Backup OperationsBackup `json:"backup"`
	// Unavailable names the parts that could not be read; they are zero above.
	Unavailable []string `json:"unavailable,omitempty"`
}

// OperationsBackup is how old the newest good backup is, and how the last try
// ended. The backups run outside the app and report here.
type OperationsBackup struct {
	// LastGoodAt is nil when no good backup has ever reported.
	LastGoodAt *time.Time `json:"lastGoodAt,omitempty"`
	// ReadBack is set when that backup was restored to check it.
	ReadBack  bool   `json:"readBack"`
	SizeBytes int64  `json:"sizeBytes"`
	Location  string `json:"location,omitempty"`
	// LastError is why the last try failed; empty when it worked.
	LastError string `json:"lastError,omitempty"`
	// LimitHours is how old the newest good backup may be, and Late is set once
	// it is older. A hosted server no backup has reported to is not late: its
	// age is unknown.
	LimitHours int  `json:"limitHours"`
	Late       bool `json:"late"`
}

// OperationsBacklog is how many items wait, and the newest of them.
type OperationsBacklog struct {
	Count int64            `json:"count"`
	Items []OperationsItem `json:"items,omitempty"`
}

// OperationsItem names one waiting item. Label holds no customer data.
type OperationsItem struct {
	ID    string    `json:"id"`
	Label string    `json:"label"`
	Since time.Time `json:"since"`
}

// OperationsItemsMax bounds the items a backlog names.
const OperationsItemsMax = 50

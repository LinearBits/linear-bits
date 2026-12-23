package admin

import (
	"crypto/rand"
	"errors"
	"regexp"
	"strings"
	"time"
)

const (
	referralPlanID   = "pro"
	referralDuration = "week"
	// referralSharePath is where a share link lands: the first room, so the
	// invitee walks a hall before anything asks them to sign up.
	referralSharePath = "/start?ref=%s#room"
	referralCodeLen   = 8
	// referralCodeAlphabet leaves out 0/O and 1/I so a code read aloud survives.
	referralCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	referralCodeAttempts = 5
	// referralHistoryLimit bounds the friends list on the profile card.
	referralHistoryLimit = 50
)

var (
	referralCodePattern = regexp.MustCompile(`^[A-Z0-9]{8}$`)

	// errReferralUnknownCode also covers a code the owner disabled: a claimant
	// is told the same thing either way.
	errReferralUnknownCode   = errors.New("referral code unknown")
	errReferralSelf          = errors.New("referral code is the claimant's own")
	errReferralUnverified    = errors.New("referral claimant has not verified their address")
	errReferralAlreadyUsed   = errors.New("referral already claimed by this profile")
	errReferralPaidHistory   = errors.New("referral claimant has paid before")
	errReferralCodeCollision = errors.New("referral code collision")
)

// newReferralCode draws eight characters from the readable alphabet.
func newReferralCode() (string, error) {
	buf := make([]byte, referralCodeLen)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	out := make([]byte, referralCodeLen)
	for i, b := range buf {
		out[i] = referralCodeAlphabet[int(b)%len(referralCodeAlphabet)]
	}
	return string(out), nil
}

// normalizeReferralCode upper-cases and trims what a form or URL carried, and
// reports whether it has the shape of a code at all. Anything else never
// reaches the database.
func normalizeReferralCode(raw string) (string, bool) {
	code := strings.ToUpper(strings.TrimSpace(raw))
	return code, referralCodePattern.MatchString(code)
}

// referralStatus is what the profile card renders.
type referralStatus struct {
	Code      string `json:"code"`
	SharePath string `json:"share_path"`
	// Invited counts claims of this member's code; Rewarded those that have
	// activated and paid the member a week.
	Invited  int `json:"invited"`
	Rewarded int `json:"rewarded"`
	// RewardsRemaining is how many more weeks the rolling cap allows.
	RewardsRemaining int `json:"rewards_remaining"`
	RewardCap        int `json:"reward_cap"`
	RewardWindowDays int `json:"reward_window_days"`
	// ClaimedUntil is set when this member themself redeemed a code.
	ClaimedUntil *string `json:"claimed_until,omitempty"`
	// CodeDisabled is true when the owner switched this member's code off.
	CodeDisabled bool `json:"code_disabled"`
	// Visits counts deduplicated visits to the member's link, all time.
	Visits int `json:"visits"`
	// Pending counts live claims whose invitee has not activated yet.
	Pending int                  `json:"pending"`
	Program referralProgramView  `json:"program"`
	History []referralHistoryRow `json:"history"`
}

// referralProgramView is the program as the profile card describes it.
type referralProgramView struct {
	Enabled             bool                    `json:"enabled"`
	RefereeRewardLabel  string                  `json:"referee_reward_label"`
	ReferrerRewardLabel string                  `json:"referrer_reward_label"`
	ShareMessage        string                  `json:"share_message"`
	Milestones          []referralMilestoneView `json:"milestones"`
}

type referralMilestoneView struct {
	Referrals   int     `json:"referrals"`
	RewardLabel string  `json:"reward_label"`
	Reached     bool    `json:"reached"`
	AwardedAt   *string `json:"awarded_at"`
}

// referralHistoryRow is one friend who claimed the member's code. The friend
// is shown masked: the member knows who they invited, and the page must not
// hand a full address to whoever is looking over their shoulder.
type referralHistoryRow struct {
	ID         string  `json:"id"`
	Friend     string  `json:"friend"`
	Status     string  `json:"status"`
	JoinedAt   string  `json:"joined_at"`
	RewardedAt *string `json:"rewarded_at"`
}

// referralClaimStatus names a claim from the member's side: joined (claimed,
// not yet activated), activated (the member was paid), or revoked.
func referralClaimStatus(rewardedAt, revokedAt *time.Time) string {
	switch {
	case revokedAt != nil:
		return "revoked"
	case rewardedAt != nil:
		return "activated"
	default:
		return "joined"
	}
}

func referralFriendLabel(email string) string {
	if strings.TrimSpace(email) == "" {
		return "a friend"
	}
	return maskEmail(strings.TrimSpace(email))
}

// referralProgramViewFor describes the program to one member. reached counts
// the member's activated, unrevoked invitees — the milestone count.
func referralProgramViewFor(p referralProgram, reached int, awardedAt map[int]time.Time) referralProgramView {
	view := referralProgramView{
		Enabled:             p.Enabled,
		RefereeRewardLabel:  compDurationLabel(p.RefereeReward),
		ReferrerRewardLabel: compDurationLabel(p.ReferrerReward),
		ShareMessage:        p.ShareMessage,
		Milestones:          make([]referralMilestoneView, 0, len(p.Milestones)),
	}
	for _, m := range p.Milestones {
		row := referralMilestoneView{
			Referrals:   m.Referrals,
			RewardLabel: compDurationLabel(m.Reward),
			Reached:     reached >= m.Referrals,
		}
		if at, ok := awardedAt[m.Referrals]; ok {
			formatted := at.UTC().Format(time.RFC3339)
			row.AwardedAt = &formatted
			row.Reached = true
		}
		view.Milestones = append(view.Milestones, row)
	}
	return view
}

// referralMailbox reduces an address to the inbox it delivers to: a plus tag
// is dropped everywhere, and Gmail also ignores dots in the local part.
func referralMailbox(email string) string {
	email = strings.ToLower(strings.TrimSpace(email))
	at := strings.LastIndexByte(email, '@')
	if at <= 0 || at == len(email)-1 {
		return ""
	}
	local, domain := email[:at], email[at+1:]
	if plus := strings.IndexByte(local, '+'); plus >= 0 {
		local = local[:plus]
	}
	if domain == "googlemail.com" {
		domain = "gmail.com"
	}
	if domain == "gmail.com" {
		local = strings.ReplaceAll(local, ".", "")
	}
	if local == "" {
		return ""
	}
	return local + "@" + domain
}

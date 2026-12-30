package admin

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The referral program's terms (migration 337).
//
// Migration 291 wrote the terms into the API as constants; they now live in
// the single public.referral_program row the owner edits from the console.
// Every reader — the claim, /api/referrals/me and the reward worker — goes
// through loadReferralProgram, and a missing row (or a database that has not
// run 337 yet) answers with migration 291's terms, so the loop never stops
// because its settings went missing.

const (
	referralMaxMilestones       = 6
	referralMaxMilestoneCount   = 1000
	referralMaxShareMessage     = 280
	referralMaxSettingsReason   = 500
	referralMaxRewardCap        = 1000
	referralMaxRewardWindowDays = 3650
	referralDefaultShareMessage = "I'm learning algorithms on LinearBits — here's a free week of Pro."
)

// referralMilestone is one bonus: once Referrals invitees have activated, the
// member gets Reward (a comp duration) on top of the per-friend reward.
type referralMilestone struct {
	Referrals int    `json:"referrals"`
	Reward    string `json:"reward"`
}

// referralProgram is the settings row as the code uses it.
type referralProgram struct {
	Enabled          bool
	RefereeReward    string
	ReferrerReward   string
	RewardCap        int
	RewardWindowDays int
	Milestones       []referralMilestone
	ShareMessage     string
	UpdatedAt        *time.Time
	UpdatedByEmail   *string
}

// defaultReferralProgram is migration 291's program: a week each way, ten per
// ninety days, and no milestones (291 had none, and a bonus nobody configured
// must never be paid because a row went missing).
func defaultReferralProgram() referralProgram {
	return referralProgram{
		Enabled:          true,
		RefereeReward:    referralDuration,
		ReferrerReward:   referralDuration,
		RewardCap:        referralRewardCap,
		RewardWindowDays: int(referralRewardWindow / (24 * time.Hour)),
		Milestones:       []referralMilestone{},
		ShareMessage:     referralDefaultShareMessage,
	}
}

func (p referralProgram) window() time.Duration {
	return time.Duration(p.RewardWindowDays) * 24 * time.Hour
}

// loadReferralProgram reads the settings row. Call it on a pool, not inside a
// transaction: an absent table (a database behind on migrations) is answered
// with the defaults, and inside a transaction that error would abort it.
func loadReferralProgram(ctx context.Context, q compRowQueryer) (referralProgram, error) {
	return loadReferralProgramWith(ctx, q, nil)
}

func loadReferralProgramWith(ctx context.Context, q compRowQueryer, profiles H1ProfilePort) (referralProgram, error) {
	p := defaultReferralProgram()
	var raw []byte
	var updatedAt time.Time
	var updatedBy *string
	err := q.QueryRow(ctx, `
select rp.enabled, rp.referee_reward, rp.referrer_reward, rp.reward_cap, rp.reward_window_days,
       rp.milestones, rp.share_message, rp.updated_at, rp.updated_by_profile_id::text
from platform.referral_program rp
where rp.id`,
	).Scan(&p.Enabled, &p.RefereeReward, &p.ReferrerReward, &p.RewardCap, &p.RewardWindowDays,
		&raw, &p.ShareMessage, &updatedAt, &updatedBy)
	if updatedBy != nil && *updatedBy != "" && profiles != nil {
		if qRows, ok := q.(interface {
			Query(context.Context, string, ...any) (pgx.Rows, error)
		}); ok {
			if summaries, sErr := profiles.ProfileSummariesByIDs(ctx, qRows, []string{*updatedBy}); sErr == nil {
				if s, ok := summaries[*updatedBy]; ok && s.Email != "" {
					email := s.Email
					updatedBy = &email
				} else {
					updatedBy = nil
				}
			}
		}
	}
	if database.IsNoRows(err) || database.IsUndefinedTable(err) {
		return defaultReferralProgram(), nil
	}
	if err != nil {
		return defaultReferralProgram(), err
	}
	p.UpdatedAt, p.UpdatedByEmail = &updatedAt, updatedBy
	p.Milestones = parseReferralMilestones(raw)
	return p.sanitized(), nil
}

// sanitized keeps a hand-edited row from paying something the program cannot
// describe: an unknown reward falls back to a week, and the cap and window stay
// inside the bounds the table's checks promise.
func (p referralProgram) sanitized() referralProgram {
	if _, ok := compDurations[p.RefereeReward]; !ok {
		p.RefereeReward = referralDuration
	}
	if _, ok := compDurations[p.ReferrerReward]; !ok {
		p.ReferrerReward = referralDuration
	}
	p.RewardCap = min(max(p.RewardCap, 0), referralMaxRewardCap)
	if p.RewardWindowDays < 1 || p.RewardWindowDays > referralMaxRewardWindowDays {
		p.RewardWindowDays = int(referralRewardWindow / (24 * time.Hour))
	}
	if p.Milestones == nil {
		p.Milestones = []referralMilestone{}
	}
	return p
}

// parseReferralMilestones reads the jsonb column leniently: entries the
// program cannot pay are dropped, duplicates keep their first reward, and the
// result is ascending so "the next milestone" is always the first unreached.
func parseReferralMilestones(raw []byte) []referralMilestone {
	var in []referralMilestone
	if len(raw) == 0 || json.Unmarshal(raw, &in) != nil {
		return []referralMilestone{}
	}
	seen := map[int]bool{}
	out := make([]referralMilestone, 0, len(in))
	for _, m := range in {
		m.Reward = strings.TrimSpace(strings.ToLower(m.Reward))
		if m.Referrals < 1 || m.Referrals > referralMaxMilestoneCount || seen[m.Referrals] {
			continue
		}
		if _, ok := compDurations[m.Reward]; !ok {
			continue
		}
		seen[m.Referrals] = true
		out = append(out, m)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Referrals < out[j].Referrals })
	return out
}

// referralMilestonesDue picks the milestones a member with `rewarded`
// activated invitees has reached and not yet been paid, ascending. A milestone
// added after a member passed it is still owed: "reached" is a count, not a
// moment, and the award row is what stops it being paid twice.
func referralMilestonesDue(milestones []referralMilestone, rewarded int, awarded map[int]bool) []referralMilestone {
	var due []referralMilestone
	for _, m := range milestones {
		if m.Referrals <= rewarded && !awarded[m.Referrals] {
			due = append(due, m)
		}
	}
	sort.Slice(due, func(i, j int) bool { return due[i].Referrals < due[j].Referrals })
	return due
}

// referralSettingsInput is the PUT body: every field optional except the
// reason, so a client that edits one setting cannot reset the rest by omission.
type referralSettingsInput struct {
	Enabled          *bool                `json:"enabled"`
	RefereeReward    *string              `json:"referee_reward"`
	ReferrerReward   *string              `json:"referrer_reward"`
	RewardCap        *int                 `json:"reward_cap"`
	RewardWindowDays *int                 `json:"reward_window_days"`
	Milestones       *[]referralMilestone `json:"milestones"`
	ShareMessage     *string              `json:"share_message"`
	Reason           string               `json:"reason"`
}

// apply overlays the input on the current program and validates the result.
func (in referralSettingsInput) apply(current referralProgram) (referralProgram, string, error) {
	next := current
	reason := strings.TrimSpace(in.Reason)
	if reason == "" {
		return next, "", errors.New("a reason is required")
	}
	if utf8.RuneCountInString(reason) > referralMaxSettingsReason {
		return next, "", fmt.Errorf("reason must be at most %d characters", referralMaxSettingsReason)
	}
	if in.Enabled != nil {
		next.Enabled = *in.Enabled
	}
	if in.RefereeReward != nil {
		next.RefereeReward = strings.TrimSpace(strings.ToLower(*in.RefereeReward))
	}
	if in.ReferrerReward != nil {
		next.ReferrerReward = strings.TrimSpace(strings.ToLower(*in.ReferrerReward))
	}
	if in.RewardCap != nil {
		next.RewardCap = *in.RewardCap
	}
	if in.RewardWindowDays != nil {
		next.RewardWindowDays = *in.RewardWindowDays
	}
	if in.Milestones != nil {
		next.Milestones = make([]referralMilestone, 0, len(*in.Milestones))
		for _, m := range *in.Milestones {
			next.Milestones = append(next.Milestones, referralMilestone{
				Referrals: m.Referrals, Reward: strings.TrimSpace(strings.ToLower(m.Reward)),
			})
		}
	}
	if in.ShareMessage != nil {
		next.ShareMessage = strings.TrimSpace(*in.ShareMessage)
	}
	return next, reason, validateReferralProgram(next)
}

// validateReferralProgram is the console's contract for the settings row.
func validateReferralProgram(p referralProgram) error {
	if _, ok := compDurations[p.RefereeReward]; !ok {
		return errors.New("referee_reward must be week, two_week, month, or year")
	}
	if _, ok := compDurations[p.ReferrerReward]; !ok {
		return errors.New("referrer_reward must be week, two_week, month, or year")
	}
	if p.RewardCap < 0 || p.RewardCap > referralMaxRewardCap {
		return fmt.Errorf("reward_cap must be between 0 and %d", referralMaxRewardCap)
	}
	if p.RewardWindowDays < 1 || p.RewardWindowDays > referralMaxRewardWindowDays {
		return fmt.Errorf("reward_window_days must be between 1 and %d", referralMaxRewardWindowDays)
	}
	if len(p.Milestones) > referralMaxMilestones {
		return fmt.Errorf("at most %d milestones", referralMaxMilestones)
	}
	prev := 0
	for i, m := range p.Milestones {
		if m.Referrals < 1 || m.Referrals > referralMaxMilestoneCount {
			return fmt.Errorf("milestone %d: referrals must be between 1 and %d", i+1, referralMaxMilestoneCount)
		}
		if m.Referrals <= prev {
			return fmt.Errorf("milestone %d: referrals must be strictly increasing", i+1)
		}
		if _, ok := compDurations[m.Reward]; !ok {
			return fmt.Errorf("milestone %d: reward must be week, two_week, month, or year", i+1)
		}
		prev = m.Referrals
	}
	if utf8.RuneCountInString(p.ShareMessage) > referralMaxShareMessage {
		return fmt.Errorf("share_message must be at most %d characters", referralMaxShareMessage)
	}
	return nil
}

// ---------------------------------------------------------------- visitor hash

// referralVisitorHash is the dedupe key for one browser on one UTC day: a
// keyed SHA-256 of the caller's address, user agent and day. The key is a
// server secret, so the stored value cannot be reversed by hashing every IPv4
// address, and the day is part of the input, so the same browser yields an
// unrelated value tomorrow and visits cannot be linked across days.
func referralVisitorHash(salt []byte, ip, userAgent string, at time.Time) string {
	mac := hmac.New(sha256.New, salt)
	mac.Write([]byte(strings.TrimSpace(ip)))
	mac.Write([]byte{0})
	mac.Write([]byte(audit.ClipUTF8(strings.TrimSpace(userAgent), 512)))
	mac.Write([]byte{0})
	mac.Write([]byte(at.UTC().Format("2006-01-02")))
	return hex.EncodeToString(mac.Sum(nil))
}

// deriveReferralVisitSalt derives the visit-hash key from the first configured
// platform secret returned by config.ReferralVisitSaltSecretFrom.
func deriveReferralVisitSalt(getenv func(string) string) []byte {
	if secret := config.ReferralVisitSaltSecretFrom(getenv); secret != "" {
		mac := hmac.New(sha256.New, []byte(secret))
		mac.Write([]byte("linearbits/referral-visit/v1"))
		return mac.Sum(nil)
	}
	return nil
}

type referralVisitSaltState struct {
	once sync.Once
	key  []byte
}

func (s *referralVisitSaltState) get() []byte {
	s.once.Do(func() {
		if secret := config.ReferralVisitSaltSecret(); secret != "" {
			mac := hmac.New(sha256.New, []byte(secret))
			mac.Write([]byte("linearbits/referral-visit/v1"))
			s.key = mac.Sum(nil)
		}
		if s.key == nil {
			buf := make([]byte, 32)
			if _, err := rand.Read(buf); err != nil {
				buf = []byte(time.Now().String())
			}
			s.key = buf
			slog.Info("referrals: no server secret for visit hashing; using a per-process salt")
		}
	})
	return s.key
}

var defaultReferralVisitSalt referralVisitSaltState

// referralVisitSalt derives the visit-hash key. With no server secret
// configured (a local run) all Handlers in this process share one random salt
// so visits still deduplicate within the process while staying private.
func (h *Handler) referralVisitSalt() []byte {
	if config.ReferralVisitSaltSecret() == "" {
		return defaultReferralVisitSalt.get()
	}
	return h.visitSalt.get()
}

// normalizeReferralLandingPath keeps the path of the page a share link opened
// and nothing else: no query (it can carry the code or a token), no fragment,
// no host. Anything that is not a site path is stored as "".
func normalizeReferralLandingPath(raw string) string {
	path := strings.TrimSpace(raw)
	if i := strings.IndexAny(path, "?#"); i >= 0 {
		path = path[:i]
	}
	if !strings.HasPrefix(path, "/") || strings.HasPrefix(path, "//") {
		return ""
	}
	for _, r := range path {
		if r < 0x20 || r == 0x7f {
			return ""
		}
	}
	return audit.ClipUTF8(path, 200)
}

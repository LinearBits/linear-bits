package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureVoiceRules = []privacy.ErasureRule{
	// voice_profiles.owner_key is the profile id stored as text with no foreign
	// key, so it is invisible to the FK sweep the test performs and was missed
	// by both erasure lists. A voice sample is the person's biometric-adjacent
	// data and the row points at the audio on disk; it goes first among the
	// content tables. voice_jobs cascades from voice_profiles but is listed so
	// the plan is explicit about it.
	{Table: "public.voice_jobs", Column: "owner_key", Action: privacy.ErasureDelete},
	{Table: "public.voice_jobs", Column: "profile_id", Action: privacy.ErasureRetain,
		Reason: "voice_jobs.profile_id references voice_profiles(id), not public.profiles(id); rows are deleted by the voice_jobs.owner_key rule above."},
}

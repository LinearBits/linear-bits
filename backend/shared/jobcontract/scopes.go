package jobcontract

// AIApplySiteAccountScope is the encryption scope key for a member's saved
// per-site AI Apply credentials. Shared between Jobs writers and Pad's
// secretrekey tool so key rotation always matches the writer's AAD scope.
func AIApplySiteAccountScope(profileID, siteKey string) string {
	return "jobs/ai-apply/" + profileID + "/site/" + siteKey
}

// AIApplySitePasswordScope is the encryption scope key for the retired
// per-candidate default AI Apply password column rotated by secretrekey.
func AIApplySitePasswordScope(profileID string) string {
	return "jobs/ai-apply/" + profileID + "/default-password"
}

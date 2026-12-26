package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureFilesRules = []privacy.ErasureRule{
	// The index of the person's files in media storage (résumé originals).
	// Both erasure paths delete the objects first (PurgeStoredFiles), best
	// effort; the bytes also live on the résumé row the Jobs block deletes
	// just before this, so the résumé's link to the file is already gone.
	{Table: "identity.user_files", Column: "owner_profile_id", Action: privacy.ErasureDelete},
}

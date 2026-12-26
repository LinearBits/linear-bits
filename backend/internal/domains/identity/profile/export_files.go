package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var exportFilesQueries = []privacy.ExportQuery{
	{
		// The files kept in media storage, as metadata like the résumé row: each
		// stays downloadable where it was uploaded. storage_key is internal.
		Key: "stored_files", Table: "identity.user_files",
		SQL: `select purpose, file_name, content_type, size_bytes, sha256, created_at
                from identity.user_files where owner_profile_id = $1
                order by created_at desc`,
	},
}

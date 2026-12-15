//go:build jobs_embedded && !no_jobs

package admin

// Linking linear-job's privacy package registers its plan, so this build's
// tests run against the plan production revokes connected apps with.
import _ "github.com/LinearBits/linear-job/privacy"

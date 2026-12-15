//go:build jobs_embedded && !no_jobs

package profile

// Linking linear-job's privacy package registers its plan, so this build's
// tests run against the plan production erases and exports with.
import _ "github.com/LinearBits/linear-job/privacy"

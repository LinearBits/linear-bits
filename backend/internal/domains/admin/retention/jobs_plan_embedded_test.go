//go:build jobs_embedded && !no_jobs

package retention

// Linking linear-job's privacy package registers its plan, so this build's
// tests run against the plan production sweeps with.
import _ "github.com/LinearBits/linear-job/privacy"

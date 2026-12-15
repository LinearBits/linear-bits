//go:build jobs_embedded && !no_jobs

package app

// Importing github.com/LinearBits/linear-job registers the Linear Jobs
// embedded runtime provider with shared/jobcontract via init().
// Default builds omit `jobs_embedded` so open-source Pad builds require no
// linear-job checkout; build with `-tags jobs_embedded` to embed Jobs.
import _ "github.com/LinearBits/linear-job"

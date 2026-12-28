//go:build jobs_embedded && !no_jobs

package main

// Register the optional embedded Jobs migration filesystem with shared/migrate.
import _ "github.com/LinearBits/linear-job"

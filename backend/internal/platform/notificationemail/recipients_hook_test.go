//go:build integration

package notificationemail

// testRecipients is the server's recipient port. Its package imports this one,
// so the external test package fills it in before any test runs.
var testRecipients RecipientPort

func SetTestRecipients(port RecipientPort) { testRecipients = port }

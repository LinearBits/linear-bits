//go:build integration

package notificationemail_test

import (
	"github.com/LinearBits/linear-bits/internal/app/mailrecipients"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

func init() { notificationemail.SetTestRecipients(mailrecipients.Port{}) }

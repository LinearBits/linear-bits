package profile

// Envelope encryption scopes for stored storage credentials.

import (
	"encoding/hex"
	"encoding/json"
	"errors"

	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
)

func storageCredentialScope(profileID, provider string) string {
	return "profile/" + profileID + "/storage/" + provider
}

func storageOAuthStateScope(profileID, provider, state string) string {
	return storageCredentialScope(profileID, provider) + "/oauth-state/" + hex.EncodeToString(storageStateHash(state))
}

func encryptJSONSecret(value any, scope string) ([]byte, error) {
	encoded, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	return sharedcrypto.EncryptSecretScoped(string(encoded), scope)
}

func decryptJSONSecret(encrypted []byte, scope string, target any) error {
	plaintext, err := sharedcrypto.DecryptSecretScoped(encrypted, scope)
	if err != nil {
		return err
	}
	if err := json.Unmarshal([]byte(plaintext), target); err != nil {
		return errors.New("stored storage credential invalid")
	}
	return nil
}

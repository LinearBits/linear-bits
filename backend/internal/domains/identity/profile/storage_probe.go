package profile

// Provider connection probes: a minimal authenticated round-trip per provider.

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

func bearerRequest(ctx context.Context, method, target, token, contentType string, body []byte) (*http.Response, error) {
	return bearerRequestWithHeaders(ctx, method, target, token, contentType, body, nil)
}

func bearerRequestWithHeaders(ctx context.Context, method, target, token, contentType string, body []byte, headers map[string]string) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, method, target, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	request.Header.Set("Authorization", "Bearer "+token)
	if contentType != "" {
		request.Header.Set("Content-Type", contentType)
	}
	for name, value := range headers {
		request.Header.Set(name, value)
	}
	client := &http.Client{
		Timeout: storageHTTPTimeout,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	return client.Do(request)
}

func expectStorageResponse(response *http.Response, result any) error {
	if response == nil {
		return errors.New("storage provider unavailable")
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, maxStorageBodyBytes+1))
	if err != nil || len(body) > maxStorageBodyBytes {
		return errors.New("storage provider response invalid")
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("storage provider connection test failed (%d)", response.StatusCode)
	}
	if result != nil && json.Unmarshal(body, result) != nil {
		return errors.New("storage provider response invalid")
	}
	return nil
}

func connectionTestFilename() (string, error) {
	token, err := randomURLToken(9)
	if err != nil {
		return "", err
	}
	return "linearbits-connection-test-" + token + ".txt", nil
}

func testGoogleDriveConnection(ctx context.Context, token string) error {
	filename, err := connectionTestFilename()
	if err != nil {
		return err
	}
	boundary, err := randomURLToken(12)
	if err != nil {
		return err
	}
	metadata, _ := json.Marshal(map[string]any{"name": filename, "appProperties": map[string]string{"linearBits": "connection-test"}})
	var payload bytes.Buffer
	fmt.Fprintf(&payload, "--%s\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n", boundary)
	payload.Write(metadata)
	fmt.Fprintf(&payload, "\r\n--%s\r\nContent-Type: text/plain\r\n\r\nLinearBits storage connection test\r\n--%s--\r\n", boundary, boundary)
	response, err := bearerRequest(ctx, http.MethodPost, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", token, "multipart/related; boundary="+boundary, payload.Bytes())
	if err != nil {
		return errors.New("google drive connection failed")
	}
	var uploaded struct {
		ID string `json:"id"`
	}
	if err := expectStorageResponse(response, &uploaded); err != nil || uploaded.ID == "" {
		if err != nil {
			return err
		}
		return errors.New("google drive connection response invalid")
	}
	deleteCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	deleteResponse, deleteErr := bearerRequest(deleteCtx, http.MethodDelete, "https://www.googleapis.com/drive/v3/files/"+url.PathEscape(uploaded.ID), token, "", nil)
	if deleteErr != nil {
		return errors.New("google drive cleanup failed")
	}
	return expectStorageResponse(deleteResponse, nil)
}

func testOneDriveConnection(ctx context.Context, token string) error {
	filename, err := connectionTestFilename()
	if err != nil {
		return err
	}
	target := "https://graph.microsoft.com/v1.0/me/drive/special/approot:/" + url.PathEscape(filename) + ":/content"
	response, err := bearerRequest(ctx, http.MethodPut, target, token, "text/plain", []byte("LinearBits storage connection test"))
	if err != nil {
		return errors.New("onedrive connection failed")
	}
	var uploaded struct {
		ID string `json:"id"`
	}
	if err := expectStorageResponse(response, &uploaded); err != nil || uploaded.ID == "" {
		if err != nil {
			return err
		}
		return errors.New("onedrive connection response invalid")
	}
	deleteCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	deleteResponse, deleteErr := bearerRequest(deleteCtx, http.MethodDelete, "https://graph.microsoft.com/v1.0/me/drive/items/"+url.PathEscape(uploaded.ID), token, "", nil)
	if deleteErr != nil {
		return errors.New("onedrive cleanup failed")
	}
	return expectStorageResponse(deleteResponse, nil)
}

func testDropboxConnection(ctx context.Context, token string) error {
	filename, err := connectionTestFilename()
	if err != nil {
		return err
	}
	path := "/" + filename
	argument, _ := json.Marshal(map[string]any{"path": path, "mode": "overwrite", "autorename": false, "mute": true})
	response, err := bearerRequestWithHeaders(
		ctx,
		http.MethodPost,
		"https://content.dropboxapi.com/2/files/upload",
		token,
		"application/octet-stream",
		[]byte("LinearBits storage connection test"),
		map[string]string{"Dropbox-API-Arg": string(argument)},
	)
	if err != nil {
		return errors.New("dropbox connection failed")
	}
	var uploaded struct {
		ID string `json:"id"`
	}
	if err := expectStorageResponse(response, &uploaded); err != nil || uploaded.ID == "" {
		if err != nil {
			return err
		}
		return errors.New("dropbox connection response invalid")
	}
	deleteBody, _ := json.Marshal(map[string]string{"path": path})
	deleteCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	deleteResponse, deleteErr := bearerRequest(deleteCtx, http.MethodPost, "https://api.dropboxapi.com/2/files/delete_v2", token, "application/json", deleteBody)
	if deleteErr != nil {
		return errors.New("dropbox cleanup failed")
	}
	return expectStorageResponse(deleteResponse, nil)
}

func testOAuthStorageConnection(ctx context.Context, provider, token string) error {
	switch provider {
	case "google_drive":
		return testGoogleDriveConnection(ctx, token)
	case "onedrive":
		return testOneDriveConnection(ctx, token)
	case "dropbox":
		return testDropboxConnection(ctx, token)
	default:
		return errors.New("unsupported storage provider")
	}
}

package profile

// S3-compatible storage: config validation, SSRF guards, and SigV4 request signing.

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/internal/platform/config"

	"github.com/LinearBits/linear-bits/shared/netguard"
)

type s3StorageConfig struct {
	Endpoint string `json:"endpoint"`
	Region   string `json:"region"`
	Bucket   string `json:"bucket"`
	Prefix   string `json:"prefix,omitempty"`
}

type s3CredentialPayload struct {
	AccessKeyID     string `json:"accessKeyId"`
	SecretAccessKey string `json:"secretAccessKey"`
	SessionToken    string `json:"sessionToken,omitempty"`
}

var (
	s3BucketPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{1,253}[A-Za-z0-9]$`)
	s3RegionPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9-]{0,99}$`)
	s3PrefixPattern = regexp.MustCompile(`^[A-Za-z0-9._/-]*$`)
)

func allowInsecureStorageEndpoints() bool {
	flags := config.LoadStorageS3Flags()
	return !flags.Production && flags.AllowInsecure
}

func allowPrivateStorageEndpoints() bool {
	flags := config.LoadStorageS3Flags()
	return !flags.Production && flags.AllowPrivate
}

func storageProductionRuntime() bool {
	return config.IsProduction()
}

func normalizeS3StorageConfig(input s3StorageConfig) (s3StorageConfig, error) {
	input.Endpoint = strings.TrimRight(strings.TrimSpace(input.Endpoint), "/")
	input.Region = strings.TrimSpace(input.Region)
	input.Bucket = strings.TrimSpace(input.Bucket)
	input.Prefix = strings.Trim(strings.TrimSpace(input.Prefix), "/")
	if input.Region == "" {
		input.Region = "us-east-1"
	}
	parsed, err := url.Parse(input.Endpoint)
	if err != nil || parsed.Hostname() == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" || (parsed.Path != "" && parsed.Path != "/") {
		return s3StorageConfig{}, errors.New("invalid S3 endpoint")
	}
	if parsed.Scheme != "https" && !(allowInsecureStorageEndpoints() && parsed.Scheme == "http") {
		return s3StorageConfig{}, errors.New("S3 endpoint must use HTTPS")
	}
	if !s3BucketPattern.MatchString(input.Bucket) || !s3RegionPattern.MatchString(input.Region) {
		return s3StorageConfig{}, errors.New("invalid S3 bucket or region")
	}
	if !s3PrefixPattern.MatchString(input.Prefix) {
		return s3StorageConfig{}, errors.New("invalid S3 prefix")
	}
	for _, segment := range strings.Split(input.Prefix, "/") {
		if segment == "." || segment == ".." {
			return s3StorageConfig{}, errors.New("invalid S3 prefix")
		}
	}
	input.Endpoint = parsed.Scheme + "://" + parsed.Host
	return input, nil
}

func validateS3Credential(credential s3CredentialPayload) error {
	credential.AccessKeyID = strings.TrimSpace(credential.AccessKeyID)
	credential.SecretAccessKey = strings.TrimSpace(credential.SecretAccessKey)
	if len(credential.AccessKeyID) < 3 || len(credential.AccessKeyID) > 256 || len(credential.SecretAccessKey) < 8 || len(credential.SecretAccessKey) > 1024 || len(credential.SessionToken) > 4096 {
		return errors.New("invalid S3 credentials")
	}
	for _, value := range []string{credential.AccessKeyID, credential.SecretAccessKey, credential.SessionToken} {
		if strings.IndexFunc(value, func(r rune) bool { return unicode.IsControl(r) || unicode.IsSpace(r) }) >= 0 {
			return errors.New("invalid S3 credentials")
		}
	}
	return nil
}

func forbiddenStorageIP(ip net.IP) bool {
	return netguard.IsBlockedIP(ip) || netguard.IsDocumentationIP(ip)
}

func isMetadataIP(ip net.IP) bool {
	if ip == nil {
		return true
	}
	// Cloud metadata endpoints (AWS/GCP/Azure IMDSv1/v2 IPv4/IPv6 and IPv6
	// link-local) remain blocked even when allowPrivate is enabled for dev MinIO.
	if ip4 := ip.To4(); ip4 != nil {
		return ip4[0] == 169 && ip4[1] == 254
	}
	return len(ip) == net.IPv6len &&
		((ip[0] == 0xfe && (ip[1]&0xc0) == 0x80) ||
			(ip[0] == 0xfd && ip[1] == 0x00 && ip[2] == 0x0e && ip[3] == 0xc2))
}

// s3Clients reuses one client per endpoint so uploads keep warm TLS connections
// instead of paying DNS, TCP and a handshake each time. The address check runs
// in DialContext on every new connection, so sharing does not weaken it.
var s3Clients = struct {
	sync.Mutex
	byKey map[string]*http.Client
}{}

const s3ClientCacheMax = 16

func safeS3HTTPClient(endpoint string) (*http.Client, error) {
	parsed, err := url.Parse(endpoint)
	if err != nil {
		return nil, errors.New("invalid S3 endpoint")
	}
	allowPrivate := allowPrivateStorageEndpoints()
	key := strconv.FormatBool(allowPrivate) + "|" + endpoint
	s3Clients.Lock()
	defer s3Clients.Unlock()
	if client, ok := s3Clients.byKey[key]; ok {
		return client, nil
	}
	if s3Clients.byKey == nil || len(s3Clients.byKey) >= s3ClientCacheMax {
		for _, stale := range s3Clients.byKey {
			stale.CloseIdleConnections()
		}
		s3Clients.byKey = make(map[string]*http.Client, 4)
	}
	client := newSafeS3HTTPClient(strings.ToLower(parsed.Hostname()), allowPrivate)
	s3Clients.byKey[key] = client
	return client, nil
}

func newSafeS3HTTPClient(expectedHost string, allowPrivate bool) *http.Client {
	dialer := &net.Dialer{Timeout: 8 * time.Second, KeepAlive: 30 * time.Second}
	transport := &http.Transport{
		Proxy:                 nil,
		ForceAttemptHTTP2:     true,
		TLSHandshakeTimeout:   8 * time.Second,
		ResponseHeaderTimeout: 12 * time.Second,
		IdleConnTimeout:       30 * time.Second,
		DialContext: func(ctx context.Context, network, address string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(address)
			if err != nil || !strings.EqualFold(strings.Trim(host, "[]"), expectedHost) {
				return nil, errors.New("S3 endpoint host changed")
			}
			addresses, err := net.DefaultResolver.LookupIPAddr(ctx, host)
			if err != nil || len(addresses) == 0 {
				return nil, errors.New("S3 endpoint could not be resolved")
			}
			var lastErr error
			for _, candidate := range addresses {
				if isMetadataIP(candidate.IP) || (!allowPrivate && forbiddenStorageIP(candidate.IP)) {
					continue
				}
				connection, dialErr := dialer.DialContext(ctx, network, net.JoinHostPort(candidate.IP.String(), port))
				if dialErr == nil {
					return connection, nil
				}
				lastErr = dialErr
			}
			if lastErr != nil {
				return nil, lastErr
			}
			return nil, errors.New("S3 endpoint resolves to a blocked address")
		},
	}
	return &http.Client{
		Transport: transport,
		Timeout:   storageHTTPTimeout,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

func hmacSHA256(key []byte, value string) []byte {
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write([]byte(value))
	return mac.Sum(nil)
}

func signS3Request(request *http.Request, body []byte, credential s3CredentialPayload, region string, now time.Time) {
	payloadDigest := sha256.Sum256(body)
	payloadHash := hex.EncodeToString(payloadDigest[:])
	amzDate := now.UTC().Format("20060102T150405Z")
	shortDate := now.UTC().Format("20060102")
	request.Header.Set("x-amz-content-sha256", payloadHash)
	request.Header.Set("x-amz-date", amzDate)
	if credential.SessionToken != "" {
		request.Header.Set("x-amz-security-token", credential.SessionToken)
	}
	headers := map[string]string{
		"host":                 request.URL.Host,
		"x-amz-content-sha256": payloadHash,
		"x-amz-date":           amzDate,
	}
	if credential.SessionToken != "" {
		headers["x-amz-security-token"] = credential.SessionToken
	}
	names := make([]string, 0, len(headers))
	for name := range headers {
		names = append(names, name)
	}
	sort.Strings(names)
	var canonicalHeaders strings.Builder
	for _, name := range names {
		canonicalHeaders.WriteString(name)
		canonicalHeaders.WriteByte(':')
		canonicalHeaders.WriteString(strings.TrimSpace(headers[name]))
		canonicalHeaders.WriteByte('\n')
	}
	signedHeaders := strings.Join(names, ";")
	canonicalRequest := strings.Join([]string{
		request.Method,
		request.URL.EscapedPath(),
		request.URL.Query().Encode(),
		canonicalHeaders.String(),
		signedHeaders,
		payloadHash,
	}, "\n")
	canonicalDigest := sha256.Sum256([]byte(canonicalRequest))
	scope := shortDate + "/" + region + "/s3/aws4_request"
	stringToSign := "AWS4-HMAC-SHA256\n" + amzDate + "\n" + scope + "\n" + hex.EncodeToString(canonicalDigest[:])
	dateKey := hmacSHA256([]byte("AWS4"+credential.SecretAccessKey), shortDate)
	regionKey := hmacSHA256(dateKey, region)
	serviceKey := hmacSHA256(regionKey, "s3")
	signingKey := hmacSHA256(serviceKey, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(signingKey, stringToSign))
	request.Header.Set("Authorization", "AWS4-HMAC-SHA256 Credential="+credential.AccessKeyID+"/"+scope+", SignedHeaders="+signedHeaders+", Signature="+signature)
}

func performSignedS3Request(ctx context.Context, client *http.Client, method, target string, body []byte, credential s3CredentialPayload, region string) error {
	request, err := http.NewRequestWithContext(ctx, method, target, bytes.NewReader(body))
	if err != nil {
		return err
	}
	signS3Request(request, body, credential, region, time.Now())
	response, err := client.Do(request)
	if err != nil {
		return errors.New("S3 connection failed")
	}
	defer response.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 8*1024))
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return s3StatusError(response.StatusCode)
	}
	return nil
}

// s3StatusError is the bucket's own refusal of a request.
type s3StatusError int

func (e s3StatusError) Error() string { return fmt.Sprintf("S3 connection test failed (%d)", int(e)) }

// s3TestProblem tells the owner which setting to look at after a failed test.
func s3TestProblem(err error) string {
	var status s3StatusError
	if errors.As(err, &status) {
		switch int(status) {
		case http.StatusUnauthorized, http.StatusForbidden:
			return "S3 connection test failed: the access key was refused, or it may not write and delete in this bucket"
		case http.StatusNotFound:
			return "S3 connection test failed: no such bucket at this endpoint"
		case http.StatusMovedPermanently, http.StatusTemporaryRedirect, http.StatusBadRequest:
			return "S3 connection test failed: check the region and the endpoint"
		}
	}
	return "S3 connection test failed"
}

func testS3Connection(ctx context.Context, config s3StorageConfig, credential s3CredentialPayload) error {
	client, err := safeS3HTTPClient(config.Endpoint)
	if err != nil {
		return err
	}
	token, err := randomURLToken(9)
	if err != nil {
		return err
	}
	key := ".linearbits/connection-test-" + token + ".txt"
	if config.Prefix != "" {
		key = config.Prefix + "/" + key
	}
	target := config.Endpoint + "/" + config.Bucket + "/" + key
	body := []byte("LinearBits storage connection test")
	if err := performSignedS3Request(ctx, client, http.MethodPut, target, body, credential, config.Region); err != nil {
		return err
	}
	deleteCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	return performSignedS3Request(deleteCtx, client, http.MethodDelete, target, nil, credential, config.Region)
}

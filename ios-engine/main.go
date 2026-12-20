package main

/*
#include <stdlib.h>
*/
import "C"

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unsafe"

	"github.com/hyperion-cs/appleseum/applekit"
	"github.com/hyperion-cs/appleseum/applekit/ipa"
	"go.yaml.in/yaml/v3"
)

const (
	storeIndexArchiveURL = "https://github.com/hyperion-cs/appleseum-store/releases/latest/download/index.v2.zip"
	storeIconsArchiveURL = "https://github.com/hyperion-cs/appleseum-store/releases/latest/download/icons.zip"
)

type savedSessionEnvelope struct {
	OwnerId    string                     `json:"ownerId"`
	Account    applekit.Account           `json:"account"`
	Parameters applekit.SessionParameters `json:"parameters"`
	Secrets    applekit.SessionSecrets    `json:"secrets"`
}

type jsonResponse struct {
	Ok      bool   `json:"ok"`
	Code    string `json:"code,omitempty"`
	Error   string `json:"error,omitempty"`
	Data    any    `json:"data,omitempty"`
	Session any    `json:"session,omitempty"`
}

type purchaseDTO struct {
	Id          int64  `json:"id"`
	Name        string `json:"name"`
	PurchasedAt string `json:"purchasedAt"`
	ArtworkUrl  string `json:"artworkUrl"`
	Size        *int64 `json:"size,omitempty"`
	Delisted    bool   `json:"delisted"`
}

type versionListDTO struct {
	Ids    []string `json:"ids"`
	Latest string   `json:"latest"`
}

type catalogProgressDTO struct {
	Loading  bool    `json:"loading"`
	Progress float64 `json:"progress"`
}

type transferSnapshot struct {
	TaskId     string  `json:"taskId"`
	Stage      string  `json:"stage"`
	Received   int64   `json:"received"`
	Total      int64   `json:"total"`
	SpeedBps   float64 `json:"speedBps"`
	ElapsedSec float64 `json:"elapsedSec"`
	Done       bool    `json:"done"`
	Ok         bool    `json:"ok"`
	Cancelled  bool    `json:"cancelled"`
	Code       string  `json:"code,omitempty"`
	Error      string  `json:"error,omitempty"`
	FinalPath  string  `json:"finalPath,omitempty"`
}

type activeTransfer struct {
	mu       sync.Mutex
	snap     transferSnapshot
	started  time.Time
	lastAt   time.Time
	lastByte int64
	cancel   context.CancelFunc
}

type ipaDetailsDTO struct {
	BundleId                 string `json:"bundleId"`
	DisplayName              string `json:"displayName"`
	Version                  string `json:"version"`
	Build                    string `json:"build"`
	MinimumOs                string `json:"minimumOs"`
	VersionId                string `json:"versionId"`
	ReleasedAt               string `json:"releasedAt"`
	ArtistName               string `json:"artistName"`
	ArtistId                 int64  `json:"artistId"`
	ItemId                   int64  `json:"itemId"`
	SizeBytes                int64  `json:"sizeBytes"`
	Sha256                   string `json:"sha256"`
	MetadataPrivacy          string `json:"metadataPrivacy"`
	AccountHint              string `json:"accountHint"`
	PortableManifest         string `json:"portableManifest"`
	PortableRecipeCount      int    `json:"portableRecipeCount"`
	ManifestReplicationCount int    `json:"manifestReplicationCount"`
	NeedsZipNormalization    bool   `json:"needsZipNormalization"`
	SinfCount                int    `json:"sinfCount"`
	CryptId                  int    `json:"cryptId"`
	CodeSignStatus           string `json:"codeSignStatus"`
	CodeSignIntegrity        string `json:"codeSignIntegrity"`
	CodeSignSigner           string `json:"codeSignSigner"`
	CodeSignTeamId           string `json:"codeSignTeamId"`
	HasCodeResources         bool   `json:"hasCodeResources"`
	HasProvisioningProfile   bool   `json:"hasProvisioningProfile"`
	ProfileType              string `json:"profileType"`
	ProfileExpiresAt         string `json:"profileExpiresAt"`
	ProfileExpired           bool   `json:"profileExpired"`
	CertExpiresAt            string `json:"certExpiresAt"`
	CertExpired              bool   `json:"certExpired"`
}

type repackOptionsDTO struct {
	CleanMetadata  bool `json:"cleanMetadata"`
	RemoveSinfs    bool `json:"removeSinfs"`
	RemovePortable bool `json:"removePortable"`
	NormalizeZip   bool `json:"normalizeZip"`
}

// YAML schema matching backend/internal/storeindex/types.go (format v2).
type storeIndexYAML struct {
	Version     uint64 `yaml:"version"`
	ReleaseId   string `yaml:"releaseId"`
	IconsSha256 string `yaml:"iconsSha256"`
	Store       struct {
		Id       string `yaml:"id"`
		Name     string `yaml:"name"`
		FilesUrl string `yaml:"filesUrl"`
	} `yaml:"store"`
	Categories []struct {
		Id   string            `yaml:"id"`
		Name map[string]string `yaml:"name"`
	} `yaml:"categories"`
	Tags []struct {
		Id    string            `yaml:"id"`
		Name  map[string]string `yaml:"name"`
		Color string            `yaml:"color"`
	} `yaml:"tags"`
	Products []struct {
		Id         string   `yaml:"id"`
		Name       string   `yaml:"name"`
		Categories []string `yaml:"categories"`
		Tags       []string `yaml:"tags"`
	} `yaml:"products"`
	Bundles []struct {
		Id            string   `yaml:"id"`
		ProductId     string   `yaml:"productId"`
		AppStoreId    uint64   `yaml:"appStoreId"`
		Name          string   `yaml:"name"`
		DeveloperName string   `yaml:"developerName"`
		Icon          string   `yaml:"icon"`
		Country       string   `yaml:"country"`
		Categories    []string `yaml:"categories"`
		Tags          []string `yaml:"tags"`
		Versions      []struct {
			Version     string `yaml:"version"`
			Build       string `yaml:"build"`
			MinOs       string `yaml:"minOs"`
			ReleasedAt  string `yaml:"releasedAt"`
			PublishedAt string `yaml:"publishedAt"`
			CdHash      string `yaml:"cdHash"`
			File        struct {
				Path   string `yaml:"path"`
				Size   uint64 `yaml:"size"`
				Sha256 string `yaml:"sha256"`
			} `yaml:"file"`
		} `yaml:"versions"`
	} `yaml:"bundles"`
}

type storeVersionDTO struct {
	Version     string `json:"version"`
	Build       string `json:"build"`
	MinOs       string `json:"minOs"`
	ReleasedAt  string `json:"releasedAt"`
	PublishedAt string `json:"publishedAt"`
	CdHash      string `json:"cdHash"`
	SizeBytes   uint64 `json:"sizeBytes"`
	Sha256      string `json:"sha256"`
	DownloadUrl string `json:"downloadUrl"`
}

type storeAppDTO struct {
	BundleId      string            `json:"bundleId"`
	Name          string            `json:"name"`
	ProductName   string            `json:"productName"`
	DeveloperName string            `json:"developerName"`
	AppStoreId    uint64            `json:"appStoreId"`
	Country       string            `json:"country"`
	Category      string            `json:"category"`
	Tags          []string          `json:"tags"`
	Icon          string            `json:"icon"`
	Version       string            `json:"version"`
	Build         string            `json:"build"`
	MinOs         string            `json:"minOs"`
	SizeBytes     uint64            `json:"sizeBytes"`
	Sha256        string            `json:"sha256"`
	DownloadUrl   string            `json:"downloadUrl"`
	ReleaseId     string            `json:"releaseId"`
	Versions      []storeVersionDTO `json:"versions"`
}

type engineState struct {
	mu              sync.Mutex
	dataDir         string
	auth            *applekit.Authenticator
	client          *applekit.Client
	drmKeys         *applekit.FairPlayAccountKeys
	drmKeysOwner    string
	catalogLoading  bool
	catalogProgress float64
	transfers       map[string]*activeTransfer
}

var engine = &engineState{
	transfers: make(map[string]*activeTransfer),
}

type portableKeyJSON struct {
	Id  uint32 `json:"id"`
	Key string `json:"key"`
}

type portableDrmPayload struct {
	V     int               `json:"v"`
	Dsid  string            `json:"dsid"`
	User  string            `json:"user"`
	Keys  []portableKeyJSON `json:"keys"`
	Label string            `json:"label,omitempty"`
}

type drmKeyExportDTO struct {
	Token    string `json:"token"`
	Json     string `json:"json"`
	Dsid     string `json:"dsid"`
	UserHex  string `json:"userHex"`
	KeyCount int    `json:"keyCount"`
	Label    string `json:"label"`
}

func encodeC(resp jsonResponse) *C.char {
	raw, err := json.Marshal(resp)
	if err != nil {
		return C.CString(`{"ok":false,"code":"marshal_error","error":"failed to encode JSON"}`)
	}
	return C.CString(string(raw))
}

func failCode(err error) string {
	if err == nil {
		return ""
	}
	if errors.Is(err, context.Canceled) {
		return "cancelled"
	}
	switch applekit.ClassifyLoginError(err) {
	case applekit.LoginTwoFactorRequired:
		return "two_factor_required"
	case applekit.LoginCredentialsRejected:
		return "credentials_rejected"
	case applekit.LoginPasswordRejected:
		return "password_rejected"
	case applekit.LoginVerificationCodeRejected:
		return "verification_code_rejected"
	case applekit.LoginVerificationExpired:
		return "verification_expired"
	case applekit.LoginDeviceVerificationRequired:
		return "device_verification_required"
	case applekit.LoginUnavailable:
		return "unavailable"
	case applekit.LoginDenied:
		return "denied"
	case applekit.LoginResponseUnexpected:
		return "unexpected_response"
	default:
		if errors.Is(err, applekit.ErrSessionExpired) {
			return "session_expired"
		}
		return "error"
	}
}

func ensureAuthLocked() (*applekit.Authenticator, error) {
	if engine.auth != nil {
		return engine.auth, nil
	}
	if engine.dataDir == "" {
		return nil, errors.New("engine not initialized")
	}
	if err := os.MkdirAll(engine.dataDir, 0o700); err != nil {
		return nil, err
	}
	statePath := filepath.Join(engine.dataDir, "apple-device.json")
	auth, err := applekit.NewAuthenticator(applekit.AuthenticatorOptions{
		StatePath: statePath,
	})
	if err != nil {
		return nil, err
	}
	engine.auth = auth
	return auth, nil
}

func buildEnvelope(c *applekit.Client) (savedSessionEnvelope, error) {
	secrets, err := c.SessionSecrets()
	if err != nil {
		return savedSessionEnvelope{}, err
	}
	return savedSessionEnvelope{
		OwnerId:    c.OwnerId(),
		Account:    c.Account(),
		Parameters: c.SessionParameters(),
		Secrets:    secrets,
	}, nil
}

func sha256File(path string) (string, int64, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", 0, err
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, f)
	if err != nil {
		return "", 0, err
	}
	return hex.EncodeToString(h.Sum(nil)), n, nil
}

func buildDetailsDTO(path string) (ipaDetailsDTO, error) {
	details, err := ipa.InspectDetails(path)
	if err != nil {
		return ipaDetailsDTO{}, err
	}
	sha, size, err := sha256File(path)
	if err != nil {
		return ipaDetailsDTO{}, err
	}

	name := details.Metadata.Name
	if name == "" {
		name = details.ItemName
	}
	if name == "" {
		name = strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	}

	return ipaDetailsDTO{
		BundleId:                 details.Metadata.Bundle,
		DisplayName:              name,
		Version:                  details.Metadata.DisplayVersion,
		Build:                    details.Metadata.Version,
		MinimumOs:                details.Metadata.MinimumOs,
		VersionId:                details.Metadata.VersionId,
		ReleasedAt:               details.Metadata.ReleasedAt,
		ArtistName:               details.ArtistName,
		ArtistId:                 details.ArtistId,
		ItemId:                   details.ItemId,
		SizeBytes:                size,
		Sha256:                   sha,
		MetadataPrivacy:          string(details.MetadataPrivacy),
		AccountHint:              details.AccountHint,
		PortableManifest:         string(details.PortableManifest),
		PortableRecipeCount:      details.PortableRecipeCount,
		ManifestReplicationCount: details.ManifestReplicationCount,
		NeedsZipNormalization:    details.NeedsZipNormalization,
		SinfCount:                len(details.Sinfs),
		CryptId:                  details.CodeSign.CryptId,
		CodeSignStatus:           string(details.CodeSign.Status),
		CodeSignIntegrity:        string(details.CodeSign.Integrity),
		CodeSignSigner:           details.CodeSign.Signer,
		CodeSignTeamId:           details.CodeSign.TeamId,
		HasCodeResources:         details.CodeSign.HasCodeResources,
		HasProvisioningProfile:   details.CodeSign.HasProvisioningProfile,
		ProfileType:              string(details.CodeSign.ProfileType),
		ProfileExpiresAt:         details.CodeSign.ProfileExpiresAt,
		ProfileExpired:           details.CodeSign.ProfileExpired,
		CertExpiresAt:            details.CodeSign.CertExpiresAt,
		CertExpired:              details.CodeSign.CertExpired,
	}, nil
}

//export Appleseum_Free
func Appleseum_Free(ptr *C.char) {
	if ptr != nil {
		C.free(unsafe.Pointer(ptr))
	}
}

//export Appleseum_Init
func Appleseum_Init(dataDir *C.char) *C.char {
	engine.mu.Lock()
	defer engine.mu.Unlock()

	engine.dataDir = C.GoString(dataDir)
	if _, err := ensureAuthLocked(); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "init_failed", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true})
}

//export Appleseum_SignIn
func Appleseum_SignIn(emailC, passwordC, codeC *C.char) *C.char {
	engine.mu.Lock()
	auth, err := ensureAuthLocked()
	engine.mu.Unlock()
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "init_failed", Error: err.Error()})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	client, err := auth.SignIn(ctx, C.GoString(emailC), C.GoString(passwordC), C.GoString(codeC))
	if err != nil {
		return encodeC(jsonResponse{
			Ok:    false,
			Code:  failCode(err),
			Error: err.Error(),
		})
	}

	env, err := buildEnvelope(client)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_encode_failed", Error: err.Error()})
	}

	engine.mu.Lock()
	engine.client = client
	engine.mu.Unlock()

	return encodeC(jsonResponse{
		Ok:      true,
		Data:    env.Account,
		Session: env,
	})
}

//export Appleseum_RestoreSession
func Appleseum_RestoreSession(sessionJSON *C.char) *C.char {
	engine.mu.Lock()
	auth, err := ensureAuthLocked()
	engine.mu.Unlock()
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "init_failed", Error: err.Error()})
	}

	var env savedSessionEnvelope
	if err := json.Unmarshal([]byte(C.GoString(sessionJSON)), &env); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_session", Error: err.Error()})
	}

	client, err := auth.OpenSession(env.Account, env.OwnerId, env.Parameters, env.Secrets, nil)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "restore_failed", Error: err.Error()})
	}

	engine.mu.Lock()
	engine.client = client
	engine.mu.Unlock()

	return encodeC(jsonResponse{Ok: true, Data: client.Account()})
}

//export Appleseum_SignOut
func Appleseum_SignOut() *C.char {
	engine.mu.Lock()
	defer engine.mu.Unlock()

	for _, t := range engine.transfers {
		if t.cancel != nil {
			t.cancel()
		}
	}
	if engine.auth != nil {
		engine.auth.CancelVerification()
	}
	if engine.client != nil {
		engine.client.ForgetSecrets()
		engine.client = nil
	}
	if engine.drmKeys != nil {
		engine.drmKeys.Clear()
		engine.drmKeys = nil
	}
	engine.drmKeysOwner = ""
	return encodeC(jsonResponse{Ok: true})
}

func cloneFairPlayKeys(src applekit.FairPlayAccountKeys) applekit.FairPlayAccountKeys {
	keysCopy := make([]applekit.FairPlayKey, len(src.Keys))
	copy(keysCopy, src.Keys)
	return applekit.FairPlayAccountKeys{
		Dsid: src.Dsid,
		User: src.User,
		Keys: keysCopy,
	}
}

func decodePortableDrmToken(input string) (applekit.FairPlayAccountKeys, error) {
	trimmed := strings.TrimSpace(input)
	if trimmed == "" {
		return applekit.FairPlayAccountKeys{}, errors.New("пустой FairPlay DRM-ключ")
	}
	var rawJSON []byte
	if strings.HasPrefix(trimmed, "{") {
		rawJSON = []byte(trimmed)
	} else {
		decoded, err := base64.StdEncoding.DecodeString(trimmed)
		if err != nil {
			decoded, err = base64.RawStdEncoding.DecodeString(trimmed)
		}
		if err != nil {
			return applekit.FairPlayAccountKeys{}, fmt.Errorf("некорректный base64 DRM-ключа: %w", err)
		}
		rawJSON = decoded
	}
	defer clear(rawJSON)

	var doc portableDrmPayload
	if err := json.Unmarshal(rawJSON, &doc); err != nil {
		return applekit.FairPlayAccountKeys{}, fmt.Errorf("некорректный JSON DRM-ключа: %w", err)
	}
	if doc.V != 1 || len(doc.Keys) == 0 {
		return applekit.FairPlayAccountKeys{}, errors.New("неподдерживаемый формат DRM-ключа")
	}
	dsid, err := strconv.ParseUint(strings.TrimSpace(doc.Dsid), 10, 64)
	if err != nil || dsid == 0 {
		return applekit.FairPlayAccountKeys{}, errors.New("некорректный DSID в DRM-ключе")
	}
	userBytes, err := hex.DecodeString(strings.TrimSpace(doc.User))
	if err != nil || len(userBytes) != 4 {
		return applekit.FairPlayAccountKeys{}, errors.New("некорректное поле user в DRM-ключе")
	}
	user := binary.BigEndian.Uint32(userBytes)

	out := applekit.FairPlayAccountKeys{
		Dsid: dsid,
		User: user,
		Keys: make([]applekit.FairPlayKey, 0, len(doc.Keys)),
	}
	for _, item := range doc.Keys {
		kb, err := hex.DecodeString(strings.TrimSpace(item.Key))
		if err != nil || len(kb) != 16 {
			clear(kb)
			out.Clear()
			return applekit.FairPlayAccountKeys{}, errors.New("некорректный 16-байтный model key в DRM-ключе")
		}
		var mk [16]byte
		copy(mk[:], kb)
		clear(kb)
		out.Keys = append(out.Keys, applekit.FairPlayKey{
			KeyId:    item.Id,
			ModelKey: mk,
		})
	}
	return out, nil
}

func encodePortableDrmExport(keys applekit.FairPlayAccountKeys, label string) (drmKeyExportDTO, error) {
	sorted := make([]applekit.FairPlayKey, len(keys.Keys))
	copy(sorted, keys.Keys)
	defer func() {
		for i := range sorted {
			sorted[i].Clear()
		}
	}()
	sort.Slice(sorted, func(i, j int) bool {
		return sorted[i].KeyId < sorted[j].KeyId
	})
	var userBuf [4]byte
	binary.BigEndian.PutUint32(userBuf[:], keys.User)
	userHex := hex.EncodeToString(userBuf[:])
	dsidStr := strconv.FormatUint(keys.Dsid, 10)

	items := make([]portableKeyJSON, len(sorted))
	for i, k := range sorted {
		items[i] = portableKeyJSON{
			Id:  k.KeyId,
			Key: hex.EncodeToString(k.ModelKey[:]),
		}
	}
	doc := portableDrmPayload{
		V:     1,
		Dsid:  dsidStr,
		User:  userHex,
		Keys:  items,
		Label: strings.TrimSpace(label),
	}
	compact, err := json.Marshal(doc)
	if err != nil {
		return drmKeyExportDTO{}, err
	}
	defer clear(compact)
	pretty, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return drmKeyExportDTO{}, err
	}
	defer clear(pretty)
	return drmKeyExportDTO{
		Token:    base64.StdEncoding.EncodeToString(compact),
		Json:     string(pretty),
		Dsid:     dsidStr,
		UserHex:  userHex,
		KeyCount: len(items),
		Label:    doc.Label,
	}, nil
}

func resolveFairPlayKeys(ctx context.Context, drmKeyToken string) (applekit.FairPlayAccountKeys, string, error) {
	if strings.TrimSpace(drmKeyToken) != "" {
		keys, err := decodePortableDrmToken(drmKeyToken)
		if err != nil {
			return applekit.FairPlayAccountKeys{}, "", err
		}
		return keys, "imported", nil
	}

	engine.mu.Lock()
	client := engine.client
	auth := engine.auth
	if client == nil || auth == nil {
		engine.mu.Unlock()
		return applekit.FairPlayAccountKeys{}, "", errors.New("войдите в Apple Account во вкладке «Аккаунт» или вставьте FairPlay DRM-ключ")
	}
	owner := client.OwnerId()
	if engine.drmKeys != nil && engine.drmKeysOwner == owner && len(engine.drmKeys.Keys) > 0 {
		cached := cloneFairPlayKeys(*engine.drmKeys)
		label := client.Account().Email
		engine.mu.Unlock()
		return cached, label, nil
	}
	label := client.Account().Email
	engine.mu.Unlock()

	keys, err := auth.FetchFairPlayKeys(ctx, client, "")
	if err != nil {
		if errors.Is(err, applekit.ErrMachineAuthorizationLimit) {
			return applekit.FairPlayAccountKeys{}, "", errors.New("достигнут лимит Apple: авторизовано 5 компьютеров")
		}
		return applekit.FairPlayAccountKeys{}, "", err
	}
	_ = auth.SaveRegistration(client)

	engine.mu.Lock()
	if engine.client == client {
		if engine.drmKeys != nil {
			engine.drmKeys.Clear()
		}
		cloned := cloneFairPlayKeys(keys)
		engine.drmKeys = &cloned
		engine.drmKeysOwner = owner
	}
	engine.mu.Unlock()

	return keys, label, nil
}

//export Appleseum_GetCatalogProgress
func Appleseum_GetCatalogProgress() *C.char {
	engine.mu.Lock()
	dto := catalogProgressDTO{
		Loading:  engine.catalogLoading,
		Progress: engine.catalogProgress,
	}
	engine.mu.Unlock()
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_ListCatalog
func Appleseum_ListCatalog() *C.char {
	engine.mu.Lock()
	client := engine.client
	engine.catalogLoading = true
	engine.catalogProgress = 0
	engine.mu.Unlock()

	defer func() {
		engine.mu.Lock()
		engine.catalogLoading = false
		engine.catalogProgress = 1
		engine.mu.Unlock()
	}()

	if client == nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_expired", Error: "Войдите в Apple Account"})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
	defer cancel()

	apps, err := client.Catalog(ctx, func(p float64) {
		engine.mu.Lock()
		engine.catalogProgress = p
		engine.mu.Unlock()
	})
	if err != nil {
		if applekit.IsPurchaseHistoryAuthentication(err) {
			return encodeC(jsonResponse{Ok: false, Code: "purchase_auth_required", Error: err.Error()})
		}
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}

	out := make([]purchaseDTO, 0, len(apps))
	for _, a := range apps {
		out = append(out, purchaseDTO{
			Id:          a.Id,
			Name:        a.Name,
			PurchasedAt: a.PurchasedAt,
			ArtworkUrl:  a.ArtworkUrl,
			Size:        a.Size,
			Delisted:    a.Delisted,
		})
	}
	return encodeC(jsonResponse{Ok: true, Data: out})
}

//export Appleseum_ListVersions
func Appleseum_ListVersions(appId C.longlong) *C.char {
	engine.mu.Lock()
	client := engine.client
	engine.mu.Unlock()
	if client == nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_expired", Error: "Войдите в Apple Account"})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	ids, latest, err := client.Versions(ctx, int64(appId))
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: versionListDTO{Ids: ids, Latest: latest}})
}

//export Appleseum_StartDownloadIPA
func Appleseum_StartDownloadIPA(taskIdC *C.char, appId C.longlong, versionIdC, outPathC *C.char) *C.char {
	taskId := C.GoString(taskIdC)
	versionId := C.GoString(versionIdC)
	outPath := C.GoString(outPathC)

	engine.mu.Lock()
	client := engine.client
	auth := engine.auth
	engine.mu.Unlock()
	if client == nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_expired", Error: "Войдите в Apple Account"})
	}

	if err := os.MkdirAll(filepath.Dir(outPath), 0o700); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	ctx, cancel := context.WithCancel(context.Background())
	now := time.Now()
	t := &activeTransfer{
		snap: transferSnapshot{
			TaskId: taskId,
			Stage:  "connecting",
		},
		started: now,
		lastAt:  now,
		cancel:  cancel,
	}

	engine.mu.Lock()
	engine.transfers[taskId] = t
	engine.mu.Unlock()

	go func() {
		defer cancel()
		finalPath, err := client.Download(ctx, int64(appId), versionId, outPath, func(p applekit.DownloadProgress) {
			t.mu.Lock()
			defer t.mu.Unlock()
			now := time.Now()
			t.snap.Stage = p.Stage
			t.snap.Received = p.Received
			t.snap.Total = p.Total
			t.snap.ElapsedSec = now.Sub(t.started).Seconds()

			dt := now.Sub(t.lastAt).Seconds()
			if dt >= 0.25 && p.Received >= t.lastByte {
				instant := float64(p.Received-t.lastByte) / dt
				if t.snap.SpeedBps <= 0 {
					t.snap.SpeedBps = instant
				} else {
					t.snap.SpeedBps = t.snap.SpeedBps*0.65 + instant*0.35
				}
				t.lastAt = now
				t.lastByte = p.Received
			}
		})

		t.mu.Lock()
		defer t.mu.Unlock()
		t.snap.Done = true
		t.snap.ElapsedSec = time.Since(t.started).Seconds()
		if err != nil {
			t.snap.Ok = false
			t.snap.Cancelled = errors.Is(err, context.Canceled)
			t.snap.Code = failCode(err)
			t.snap.Error = err.Error()
			_ = os.Remove(outPath)
			return
		}
		if auth != nil {
			_ = auth.SaveRegistration(client)
		}
		t.snap.Ok = true
		t.snap.Stage = "done"
		t.snap.FinalPath = finalPath
	}()

	return encodeC(jsonResponse{Ok: true, Data: taskId})
}

//export Appleseum_GetTransfer
func Appleseum_GetTransfer(taskIdC *C.char) *C.char {
	taskId := C.GoString(taskIdC)
	engine.mu.Lock()
	t, ok := engine.transfers[taskId]
	engine.mu.Unlock()
	if !ok {
		return encodeC(jsonResponse{Ok: false, Code: "not_found", Error: "transfer not found"})
	}

	t.mu.Lock()
	snap := t.snap
	if !snap.Done {
		snap.ElapsedSec = time.Since(t.started).Seconds()
	}
	t.mu.Unlock()

	return encodeC(jsonResponse{Ok: true, Data: snap})
}

//export Appleseum_CancelTransfer
func Appleseum_CancelTransfer(taskIdC *C.char) *C.char {
	taskId := C.GoString(taskIdC)
	engine.mu.Lock()
	t, ok := engine.transfers[taskId]
	engine.mu.Unlock()
	if !ok {
		return encodeC(jsonResponse{Ok: true})
	}
	t.mu.Lock()
	cancelFn := t.cancel
	t.mu.Unlock()
	if cancelFn != nil {
		cancelFn()
	}
	return encodeC(jsonResponse{Ok: true})
}

//export Appleseum_DownloadIPA
func Appleseum_DownloadIPA(appId C.longlong, versionIdC, outPathC *C.char) *C.char {
	engine.mu.Lock()
	client := engine.client
	auth := engine.auth
	engine.mu.Unlock()
	if client == nil {
		return encodeC(jsonResponse{Ok: false, Code: "session_expired", Error: "Войдите в Apple Account"})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Minute)
	defer cancel()

	outPath := C.GoString(outPathC)
	if err := os.MkdirAll(filepath.Dir(outPath), 0o700); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	finalPath, err := client.Download(ctx, int64(appId), C.GoString(versionIdC), outPath, nil)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}
	if auth != nil {
		_ = auth.SaveRegistration(client)
	}
	return encodeC(jsonResponse{Ok: true, Data: finalPath})
}

//export Appleseum_InspectIPA
func Appleseum_InspectIPA(pathC *C.char) *C.char {
	dto, err := buildDetailsDTO(C.GoString(pathC))
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_RepackIPA
func Appleseum_RepackIPA(srcPathC, dstPathC, optsJSON *C.char) *C.char {
	src := C.GoString(srcPathC)
	dst := C.GoString(dstPathC)

	var opts repackOptionsDTO
	if err := json.Unmarshal([]byte(C.GoString(optsJSON)), &opts); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_options", Error: err.Error()})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	_, err := ipa.RepackIpa(ctx, src, dst, ipa.RepackOptions{
		CleanMetadata:  opts.CleanMetadata,
		RemoveSinfs:    opts.RemoveSinfs,
		RemovePortable: opts.RemovePortable,
		NormalizeZip:   opts.NormalizeZip,
		AllowInPlace:   src == dst,
	})
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "repack_failed", Error: err.Error()})
	}
	dto, err := buildDetailsDTO(dst)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_UnbindIPA
func Appleseum_UnbindIPA(srcPathC, dstPathC *C.char) *C.char {
	src := C.GoString(srcPathC)
	dst := C.GoString(dstPathC)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	_, err := ipa.RepackIpa(ctx, src, dst, ipa.RepackOptions{
		CleanMetadata: true,
		NormalizeZip:  true,
		AllowInPlace:  src == dst,
	})
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "repack_failed", Error: err.Error()})
	}
	dto, err := buildDetailsDTO(dst)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_ExportDrmKey
func Appleseum_ExportDrmKey() *C.char {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	keys, label, err := resolveFairPlayKeys(ctx, "")
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}
	defer keys.Clear()

	dto, err := encodePortableDrmExport(keys, label)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "drm_export_failed", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_ExportAccountIPA
func Appleseum_ExportAccountIPA(srcPathC, dstPathC, drmKeyTokenC *C.char) *C.char {
	src := C.GoString(srcPathC)
	dst := C.GoString(dstPathC)
	drmToken := C.GoString(drmKeyTokenC)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	if err := os.MkdirAll(filepath.Dir(dst), 0o700); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	manifest, err := ipa.ReadPortableManifest(src)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			details, inspErr := ipa.InspectDetails(src)
			if inspErr == nil && len(details.Sinfs) > 0 {
				if strings.TrimSpace(drmToken) == "" {
					if _, err := ipa.RepackIpa(ctx, src, dst, ipa.RepackOptions{
						CleanMetadata: true,
						NormalizeZip:  true,
						AllowInPlace:  src == dst,
					}); err != nil {
						return encodeC(jsonResponse{Ok: false, Code: "repack_failed", Error: err.Error()})
					}
					dto, err := buildDetailsDTO(dst)
					if err != nil {
						return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
					}
					return encodeC(jsonResponse{Ok: true, Data: dto})
				}

				srcKeys, _, srcKeyErr := resolveFairPlayKeys(ctx, "")
				if srcKeyErr != nil {
					return encodeC(jsonResponse{Ok: false, Code: failCode(srcKeyErr), Error: srcKeyErr.Error()})
				}
				defer srcKeys.Clear()

				recipes := make([]ipa.PortableSinfRecipe, 0, len(details.Sinfs))
				for _, s := range details.Sinfs {
					recipe, ok, rErr := applekit.ExtractSinfRecipeFromKeys(s.Raw, srcKeys.User, srcKeys.Keys)
					if rErr != nil {
						return encodeC(jsonResponse{Ok: false, Code: "extract_sinf_failed", Error: rErr.Error()})
					}
					if !ok {
						return encodeC(jsonResponse{Ok: false, Code: "drm_key_mismatch", Error: "Для перепривязки на чужой DRM-ключ сначала сделайте IPA «Переносимым» или войдите в исходный Apple Account."})
					}
					recipes = append(recipes, ipa.PortableSinfRecipe{
						SinfPath:  s.Path,
						InnerKey:  append([]byte(nil), recipe.InnerKey[:]...),
						InnerIviv: append([]byte(nil), recipe.InnerIviv[:]...),
						Righ:      append([]byte(nil), recipe.Righ...),
					})
					recipe.Clear()
				}
				manifest = ipa.PortableManifest{Version: 1, Sinfs: recipes}
			} else {
				return encodeC(jsonResponse{
					Ok:    false,
					Code:  "missing_portable_manifest",
					Error: "В этом IPA нет AppleseumManifest.json и нет SINF-рецептов для синтеза.",
				})
			}
		} else {
			return encodeC(jsonResponse{Ok: false, Code: "invalid_portable_manifest", Error: err.Error()})
		}
	}
	defer manifest.Clear()

	keys, _, err := resolveFairPlayKeys(ctx, drmToken)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
	}
	defer keys.Clear()

	targetKey, ok := applekit.SelectSynthesizeKey(keys.Keys)
	if !ok {
		return encodeC(jsonResponse{Ok: false, Code: "missing_drm_key", Error: "Не найден подходящий FairPlay-ключ для синтеза SINF."})
	}

	sinfs, err := ipa.SynthesizeSinfsFromManifest(manifest, keys.Dsid, keys.User, targetKey.KeyId, targetKey.ModelKey)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "synthesize_failed", Error: err.Error()})
	}
	defer func() {
		for _, body := range sinfs {
			clear(body)
		}
	}()

	workSrc := src
	var tempNorm string
	details, inspErr := ipa.InspectDetails(src)
	if inspErr == nil && (details.MetadataPrivacy == ipa.MetadataAccount || details.NeedsZipNormalization || len(details.Sinfs) > 0) {
		tf, err := os.CreateTemp(filepath.Dir(dst), ".norm-*")
		if err != nil {
			return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
		}
		tempNorm = tf.Name()
		tf.Close()
		defer os.Remove(tempNorm)

		if _, err := ipa.RepackIpa(ctx, src, tempNorm, ipa.RepackOptions{
			CleanMetadata: true,
			RemoveSinfs:   true,
			NormalizeZip:  true,
		}); err != nil {
			return encodeC(jsonResponse{Ok: false, Code: "repack_failed", Error: err.Error()})
		}
		workSrc = tempNorm
	}

	overlay, err := ipa.OpenSinfOverlay(workSrc, sinfs)
	if err != nil && errors.Is(err, ipa.ErrOverlayNotTailContiguous) && tempNorm == "" {
		tf, tErr := os.CreateTemp(filepath.Dir(dst), ".norm-*")
		if tErr != nil {
			return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: tErr.Error()})
		}
		tempNorm = tf.Name()
		tf.Close()
		defer os.Remove(tempNorm)

		if _, rErr := ipa.RepackIpa(ctx, src, tempNorm, ipa.RepackOptions{
			CleanMetadata: true,
			NormalizeZip:  true,
		}); rErr != nil {
			return encodeC(jsonResponse{Ok: false, Code: "repack_failed", Error: rErr.Error()})
		}
		overlay, err = ipa.OpenSinfOverlay(tempNorm, sinfs)
	}
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "overlay_failed", Error: err.Error()})
	}

	outTmp, err := os.CreateTemp(filepath.Dir(dst), ".account-ipa-*")
	if err != nil {
		overlay.Close()
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}
	outTmpName := outTmp.Name()
	_, copyErr := io.Copy(outTmp, overlay)
	closeOverlayErr := overlay.Close()
	syncErr := outTmp.Sync()
	closeOutErr := outTmp.Close()
	if copyErr != nil || closeOverlayErr != nil || syncErr != nil || closeOutErr != nil {
		os.Remove(outTmpName)
		firstErr := errors.Join(copyErr, closeOverlayErr, syncErr, closeOutErr)
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: firstErr.Error()})
	}
	if err := os.Rename(outTmpName, dst); err != nil {
		os.Remove(outTmpName)
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	dto, err := buildDetailsDTO(dst)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_MakePortableIPA
func Appleseum_MakePortableIPA(srcPathC, dstPathC *C.char) *C.char {
	src := C.GoString(srcPathC)
	dst := C.GoString(dstPathC)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	details, err := ipa.InspectDetails(src)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
	}

	var manifestBytes []byte
	if details.PortableManifest != ipa.PortableValid {
		if len(details.Sinfs) == 0 {
			return encodeC(jsonResponse{Ok: false, Code: "missing_sinf", Error: "В IPA нет ни AppleseumManifest.json, ни SC_Info/*.sinf для создания переносимой копии."})
		}
		keys, _, err := resolveFairPlayKeys(ctx, "")
		if err != nil {
			return encodeC(jsonResponse{Ok: false, Code: failCode(err), Error: err.Error()})
		}
		defer keys.Clear()

		recipes := make([]ipa.PortableSinfRecipe, 0, len(details.Sinfs))
		for _, s := range details.Sinfs {
			recipe, ok, err := applekit.ExtractSinfRecipeFromKeys(s.Raw, keys.User, keys.Keys)
			if err != nil {
				return encodeC(jsonResponse{Ok: false, Code: "extract_sinf_failed", Error: err.Error()})
			}
			if !ok {
				return encodeC(jsonResponse{Ok: false, Code: "drm_key_mismatch", Error: "Текущий FairPlay-ключ не подходит к SINF этого IPA (возможно, приложение скачано с другого Apple Account)."})
			}
			recipes = append(recipes, ipa.PortableSinfRecipe{
				SinfPath:  s.Path,
				InnerKey:  append([]byte(nil), recipe.InnerKey[:]...),
				InnerIviv: append([]byte(nil), recipe.InnerIviv[:]...),
				Righ:      append([]byte(nil), recipe.Righ...),
			})
			recipe.Clear()
		}

		manifestBytes, err = ipa.EncodePortableManifest(recipes)
		for i := range recipes {
			clear(recipes[i].InnerKey)
			clear(recipes[i].InnerIviv)
			clear(recipes[i].Righ)
		}
		if err != nil {
			return encodeC(jsonResponse{Ok: false, Code: "encode_manifest_failed", Error: err.Error()})
		}
		defer clear(manifestBytes)
	}

	if _, err := ipa.RepackIpa(ctx, src, dst, ipa.RepackOptions{
		CleanMetadata:    true,
		RemoveSinfs:      true,
		PortableManifest: manifestBytes,
		NormalizeZip:     true,
		AllowInPlace:     src == dst,
	}); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "repack_failed", Error: err.Error()})
	}

	dto, err := buildDetailsDTO(dst)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "invalid_ipa", Error: err.Error()})
	}
	return encodeC(jsonResponse{Ok: true, Data: dto})
}

//export Appleseum_FetchStoreIndex
func Appleseum_FetchStoreIndex(cacheDirC *C.char) *C.char {
	cacheDir := C.GoString(cacheDirC)
	if err := os.MkdirAll(cacheDir, 0o700); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	zipPath := filepath.Join(cacheDir, "index.v2.zip")
	httpClient := &http.Client{Timeout: 45 * time.Second}
	req, _ := http.NewRequest(http.MethodGet, storeIndexArchiveURL, nil)
	req.Header.Set("User-Agent", "Appleseum-StoreClient")

	resp, err := httpClient.Do(req)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "network_error", Error: err.Error()})
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return encodeC(jsonResponse{Ok: false, Code: "http_error", Error: fmt.Sprintf("HTTP %d from appleseum-store", resp.StatusCode)})
	}

	tmp, err := os.Create(zipPath)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}
	if _, err := io.Copy(tmp, io.LimitReader(resp.Body, 24*1024*1024)); err != nil {
		tmp.Close()
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}
	tmp.Close()

	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "zip_error", Error: err.Error()})
	}
	defer zr.Close()

	var yamlBytes []byte
	for _, f := range zr.File {
		if f.Name == "index.v2.yaml" || strings.HasSuffix(f.Name, "/index.v2.yaml") {
			rc, err := f.Open()
			if err != nil {
				return encodeC(jsonResponse{Ok: false, Code: "zip_error", Error: err.Error()})
			}
			yamlBytes, err = io.ReadAll(io.LimitReader(rc, 32*1024*1024))
			rc.Close()
			if err != nil {
				return encodeC(jsonResponse{Ok: false, Code: "zip_error", Error: err.Error()})
			}
			break
		}
	}
	if len(yamlBytes) == 0 {
		return encodeC(jsonResponse{Ok: false, Code: "missing_index", Error: "index.v2.yaml not found inside index.v2.zip"})
	}

	var idx storeIndexYAML
	if err := yaml.Unmarshal(yamlBytes, &idx); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "yaml_error", Error: err.Error()})
	}

	categories := map[string]string{}
	for _, c := range idx.Categories {
		name := c.Name["ru"]
		if name == "" {
			name = c.Name["en"]
		}
		if name == "" {
			name = c.Id
		}
		categories[c.Id] = name
	}

	tags := map[string]string{}
	for _, tg := range idx.Tags {
		name := tg.Name["ru"]
		if name == "" {
			name = tg.Name["en"]
		}
		if name == "" {
			name = tg.Id
		}
		tags[tg.Id] = name
	}

	products := map[string]string{}
	for _, p := range idx.Products {
		products[p.Id] = p.Name
	}

	filesRoot := strings.TrimRight(idx.Store.FilesUrl, "/")
	out := make([]storeAppDTO, 0, len(idx.Bundles))
	for _, b := range idx.Bundles {
		if len(b.Versions) == 0 {
			continue
		}
		versions := make([]storeVersionDTO, 0, len(b.Versions))
		for i := len(b.Versions) - 1; i >= 0; i-- {
			v := b.Versions[i]
			relPath := strings.TrimLeft(v.File.Path, "/")
			dlURL := ""
			if filesRoot != "" && relPath != "" {
				dlURL = filesRoot + "/" + relPath
			}
			versions = append(versions, storeVersionDTO{
				Version:     v.Version,
				Build:       v.Build,
				MinOs:       v.MinOs,
				ReleasedAt:  v.ReleasedAt,
				PublishedAt: v.PublishedAt,
				CdHash:      v.CdHash,
				SizeBytes:   v.File.Size,
				Sha256:      v.File.Sha256,
				DownloadUrl: dlURL,
			})
		}
		latest := versions[0]
		catName := ""
		if len(b.Categories) > 0 {
			catName = categories[b.Categories[0]]
		}
		tagNames := make([]string, 0, len(b.Tags))
		for _, tid := range b.Tags {
			if label := tags[tid]; label != "" {
				tagNames = append(tagNames, label)
			}
		}
		out = append(out, storeAppDTO{
			BundleId:      b.Id,
			Name:          b.Name,
			ProductName:   products[b.ProductId],
			DeveloperName: b.DeveloperName,
			AppStoreId:    b.AppStoreId,
			Country:       b.Country,
			Category:      catName,
			Tags:          tagNames,
			Icon:          b.Icon,
			Version:       latest.Version,
			Build:         latest.Build,
			MinOs:         latest.MinOs,
			SizeBytes:     latest.SizeBytes,
			Sha256:        latest.Sha256,
			DownloadUrl:   latest.DownloadUrl,
			ReleaseId:     idx.ReleaseId,
			Versions:      versions,
		})
	}

	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})

	return encodeC(jsonResponse{Ok: true, Data: out})
}

//export Appleseum_FetchStoreIcons
func Appleseum_FetchStoreIcons(cacheDirC *C.char) *C.char {
	cacheDir := C.GoString(cacheDirC)
	iconsDir := filepath.Join(cacheDir, "icons")
	if err := os.MkdirAll(iconsDir, 0o700); err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}

	zipPath := filepath.Join(cacheDir, "icons.zip")
	httpClient := &http.Client{Timeout: 60 * time.Second}
	req, _ := http.NewRequest(http.MethodGet, storeIconsArchiveURL, nil)
	req.Header.Set("User-Agent", "Appleseum-StoreClient")

	resp, err := httpClient.Do(req)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "network_error", Error: err.Error()})
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return encodeC(jsonResponse{Ok: false, Code: "http_error", Error: fmt.Sprintf("HTTP %d from icons.zip", resp.StatusCode)})
	}

	tmp, err := os.Create(zipPath)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}
	if _, err := io.Copy(tmp, io.LimitReader(resp.Body, 64*1024*1024)); err != nil {
		tmp.Close()
		return encodeC(jsonResponse{Ok: false, Code: "io_error", Error: err.Error()})
	}
	tmp.Close()

	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		return encodeC(jsonResponse{Ok: false, Code: "zip_error", Error: err.Error()})
	}
	defer zr.Close()

	count := 0
	for _, f := range zr.File {
		if f.FileInfo().IsDir() {
			continue
		}
		base := filepath.Base(f.Name)
		if base == "" || base == "." || base == ".." {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			continue
		}
		dst := filepath.Join(iconsDir, base)
		out, err := os.Create(dst)
		if err != nil {
			rc.Close()
			continue
		}
		_, _ = io.Copy(out, io.LimitReader(rc, 2*1024*1024))
		out.Close()
		rc.Close()
		count++
	}
	return encodeC(jsonResponse{Ok: true, Data: count})
}

func main() {}

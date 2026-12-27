package serviceQuestionBankImpl

import (
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
	interConfig "github.com/wensboy/ticube/backend/internal/config"
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// startAutoSyncMonitor launches the background loop that syncs banks configured with mode auto.
func (s *QuestionBankService) startAutoSyncMonitor() {
	s.mu.Lock()
	s.stopCh = make(chan struct{})
	s.wakeCh = make(chan struct{}, 1)
	s.mu.Unlock()
	s.monitorWG.Add(1)
	go s.autoSyncLoop()
}

// stopAutoSyncMonitor stops the loop and waits for it to leave.
func (s *QuestionBankService) stopAutoSyncMonitor() {
	s.stopOnce.Do(func() {
		s.mu.RLock()
		stopCh := s.stopCh
		s.mu.RUnlock()
		if stopCh != nil {
			close(stopCh)
		}
	})
	s.monitorWG.Wait()
}

// wakeAutoSync asks the monitor to recompute the next due time after a config or bank list change.
func (s *QuestionBankService) wakeAutoSync() {
	s.mu.RLock()
	wakeCh := s.wakeCh
	s.mu.RUnlock()
	if wakeCh == nil {
		return
	}
	select {
	case wakeCh <- struct{}{}:
	default:
	}
}

// autoSyncLoop sleeps until the nearest auto sync is due or a wake signal arrives.
func (s *QuestionBankService) autoSyncLoop() {
	defer s.monitorWG.Done()
	for {
		s.mu.RLock()
		stopCh := s.stopCh
		wakeCh := s.wakeCh
		s.mu.RUnlock()
		if stopCh == nil || wakeCh == nil {
			return
		}

		delay, found := s.nextAutoSyncDelay(time.Now())
		if !found {
			select {
			case <-stopCh:
				return
			case <-wakeCh:
				continue
			}
		}
		if delay <= 0 {
			s.runDueAutoSync(time.Now())
			continue
		}
		timer := time.NewTimer(delay)
		select {
		case <-stopCh:
			timer.Stop()
			return
		case <-wakeCh:
			timer.Stop()
			continue
		case <-timer.C:
			s.runDueAutoSync(time.Now())
		}
	}
}

// nextAutoSyncDelay answers the wait until the nearest auto bank is due and whether any auto bank exists.
func (s *QuestionBankService) nextAutoSyncDelay(now time.Time) (time.Duration, bool) {
	s.mu.RLock()
	banks := make([]*bankRecord, len(s.banks))
	copy(banks, s.banks)
	s.mu.RUnlock()

	nearest := time.Duration(0)
	found := false
	for _, bank := range banks {
		s.mu.RLock()
		config := bank.config
		lastSync := bank.lastSync
		s.mu.RUnlock()
		if config.Mode != serviceQuestionBank.SyncModeAuto {
			continue
		}
		interval, err := interConfig.ParseDuration(config.Interval)
		if err != nil || interval <= 0 {
			continue
		}
		delay := time.Duration(0)
		if !lastSync.IsZero() {
			dueAt := lastSync.Add(interval)
			if dueAt.After(now) {
				delay = dueAt.Sub(now)
			}
		}
		if !found || delay < nearest {
			nearest = delay
			found = true
		}
	}
	return nearest, found
}

// runDueAutoSync syncs every auto bank whose interval elapsed since its last sync attempt.
func (s *QuestionBankService) runDueAutoSync(now time.Time) {
	s.mu.RLock()
	banks := make([]*bankRecord, len(s.banks))
	copy(banks, s.banks)
	s.mu.RUnlock()

	for _, bank := range banks {
		s.mu.RLock()
		config := bank.config
		lastSync := bank.lastSync
		s.mu.RUnlock()
		if config.Mode != serviceQuestionBank.SyncModeAuto {
			continue
		}
		interval, err := interConfig.ParseDuration(config.Interval)
		if err != nil || interval <= 0 {
			continue
		}
		if !lastSync.IsZero() && now.Sub(lastSync) < interval {
			continue
		}
		if _, syncErr := s.syncRecord(bank); syncErr != nil {
			slog.Default().Warn("question bank auto sync failed",
				"group", "questionbank", "bank", bank.meta.Key, "err", syncErr)
		}
	}
}

// syncRecord runs one sync attempt for a bank, applying the configured source and overlay mode.
func (s *QuestionBankService) syncRecord(bank *bankRecord) (serviceQuestionBank.BankMetaDto, error) {
	s.syncMu.Lock()
	defer s.syncMu.Unlock()

	s.mu.RLock()
	meta := bank.meta
	config := bank.config
	id := bank.id
	uid := bank.uid
	s.mu.RUnlock()
	now := time.Now()
	nowUnix := now.Unix()
	fail := func(err error) (serviceQuestionBank.BankMetaDto, error) {
		slog.Default().Warn("question bank sync failed",
			"group", "questionbank", "bank", meta.Key, "err", err)
		return s.markSyncFailed(bank, id, meta, now)
	}

	source, resolveErr := s.resolveSyncSource(config)
	if resolveErr != nil {
		return fail(resolveErr)
	}
	currentPath := filepath.Clean(meta.Path)
	targetPath := currentPath
	sourcePath := filepath.Clean(source)

	if sourcePath != currentPath {
		sourceBank, parseErr := s.parser.Serialize(sourcePath)
		if parseErr != nil {
			return fail(fmt.Errorf("parse sync source: %w", parseErr))
		}
		if compareVersions(sourceBank.meta.Version, meta.Version) > 0 {
			overlayPath, overlayErr := s.applyOverlay(meta, config, sourcePath, sourceBank)
			if overlayErr != nil {
				return fail(overlayErr)
			}
			targetPath = overlayPath
		}
	}

	reloaded, parseErr := s.parser.Serialize(targetPath)
	if parseErr != nil {
		return fail(fmt.Errorf("parse synced bank: %w", parseErr))
	}
	s.mu.RLock()
	carryMarks(bank, reloaded)
	currentConfig := bank.config
	currentPin := bank.meta.Pin
	currentVerify := bank.meta.VerifyStatus
	s.mu.RUnlock()
	reloaded.id = id
	reloaded.uid = uid
	reloaded.meta.Key = meta.Key
	reloaded.meta.Pin = currentPin
	reloaded.meta.VerifyStatus = currentVerify
	reloaded.config = currentConfig
	reloaded.meta.SyncStatus = serviceQuestionBank.StatusSuccess
	reloaded.meta.SyncedAt = now.Format(time.RFC3339)
	reloaded.lastSync = now

	if err := s.persistBank(reloaded); err != nil {
		_ = s.saveBankState(id, serviceQuestionBank.StatusFailed, currentVerify)
		s.mu.Lock()
		bank.meta.SyncStatus = serviceQuestionBank.StatusFailed
		bank.lastSync = now
		s.mu.Unlock()
		s.recordSyncAnalysis(id, serviceQuestionBank.StatusFailed, nowUnix)
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	s.add(reloaded, true)
	s.recordSyncAnalysis(reloaded.id, reloaded.meta.SyncStatus, nowUnix)
	s.recordVerificationAnalysis(reloaded.id, reloaded.meta.VerifyStatus, nowUnix)
	return reloaded.meta, nil
}

// markSyncFailed records a failed sync attempt on the bank state, analysis history and in memory last sync time.
func (s *QuestionBankService) markSyncFailed(
	bank *bankRecord,
	bankID int64,
	meta serviceQuestionBank.BankMetaDto,
	now time.Time,
) (serviceQuestionBank.BankMetaDto, error) {
	at := now.Unix()
	s.mu.Lock()
	bank.meta.SyncStatus = serviceQuestionBank.StatusFailed
	bank.lastSync = now
	s.mu.Unlock()
	if err := s.saveBankState(bankID, serviceQuestionBank.StatusFailed, meta.VerifyStatus); err != nil {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	s.recordSyncAnalysis(bankID, serviceQuestionBank.StatusFailed, at)
	s.recordVerificationAnalysis(bankID, meta.VerifyStatus, at)
	return bank.meta, nil
}

// resolveSyncSource resolves the configured proto source resource to a local directory.
func (s *QuestionBankService) resolveSyncSource(config syncConfigRecord) (string, error) {
	if strings.TrimSpace(config.Source) == "" {
		return "", fmt.Errorf("sync source is empty")
	}
	return resolveSyncSourcePath(config.Source)
}

// resolveSyncSourcePath resolves a sync source. Plain local paths and local:// resources resolve through the local
// filesystem; remote schemes such as https are reserved here for a later upstream fetcher.
func resolveSyncSourcePath(value string) (string, error) {
	resource, err := interConfig.NewResource(value)
	if err != nil {
		return "", err
	}
	switch {
	case resource.IsLocal():
		return resource.FsPath()
	case resource.Scheme() == "https":
		return "", fmt.Errorf("sync source scheme %q is not supported yet", resource.Scheme())
	default:
		return "", fmt.Errorf("unsupported sync source scheme %q", resource.Scheme())
	}
}

// applyOverlay writes a newer source bank over the current bank according to the configured overlay mode and answers
// the directory the resulting bank lives in.
func (s *QuestionBankService) applyOverlay(
	meta serviceQuestionBank.BankMetaDto,
	config syncConfigRecord,
	sourcePath string,
	sourceBank *bankRecord,
) (string, error) {
	currentPath := filepath.Clean(meta.Path)
	switch config.OverlayMode {
	case serviceQuestionBank.OverlayModeMerge:
		if err := copyTree(sourcePath, currentPath, true); err != nil {
			return "", fmt.Errorf("merge sync source: %w", err)
		}
		return currentPath, nil
	case serviceQuestionBank.OverlayModeStacked:
		version := strings.TrimSpace(sourceBank.meta.Version)
		if version == "" || filepath.Base(version) != version || version == "." || version == ".." {
			return "", fmt.Errorf("sync source version %q is not a valid directory name", version)
		}
		target := filepath.Join(s.root, meta.Key, version)
		if err := os.RemoveAll(target); err != nil {
			return "", fmt.Errorf("clean stacked version directory: %w", err)
		}
		if err := copyTree(sourcePath, target, true); err != nil {
			return "", fmt.Errorf("stack sync source: %w", err)
		}
		if err := setManifestFallback(target, meta.Version, currentPath); err != nil {
			return "", err
		}
		return target, nil
	case serviceQuestionBank.OverlayModeBackup:
		backup := filepath.Join(s.root, meta.Key)
		if currentPath == backup || strings.HasPrefix(currentPath, backup+string(filepath.Separator)) {
			backup = filepath.Join(s.root, meta.Key+"-backup")
		}
		if err := os.RemoveAll(backup); err != nil {
			return "", fmt.Errorf("clean backup directory: %w", err)
		}
		if err := copyTree(currentPath, backup, true); err != nil {
			return "", fmt.Errorf("backup current bank: %w", err)
		}
		if err := copyTree(sourcePath, currentPath, true); err != nil {
			return "", fmt.Errorf("merge sync source: %w", err)
		}
		if err := setManifestFallback(currentPath, meta.Version, backup); err != nil {
			return "", err
		}
		return currentPath, nil
	default:
		return "", fmt.Errorf("unknown overlay mode %q", config.OverlayMode)
	}
}

// copyTree copies every directory and file of source into target. When overwrite is false existing target files stay.
func copyTree(source, target string, overwrite bool) error {
	sourceAbs, err := filepath.Abs(source)
	if err != nil {
		return err
	}
	targetAbs, err := filepath.Abs(target)
	if err != nil {
		return err
	}
	if sourceAbs == targetAbs {
		return nil
	}
	if strings.HasPrefix(targetAbs, sourceAbs+string(filepath.Separator)) {
		return fmt.Errorf("copy target %q is inside source %q", targetAbs, sourceAbs)
	}
	return filepath.WalkDir(sourceAbs, func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		relative, err := filepath.Rel(sourceAbs, path)
		if err != nil {
			return err
		}
		destination := filepath.Join(targetAbs, relative)
		if entry.IsDir() {
			return os.MkdirAll(destination, 0o755)
		}
		if !overwrite {
			if _, statErr := os.Stat(destination); statErr == nil {
				return nil
			}
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		if err := os.MkdirAll(filepath.Dir(destination), 0o755); err != nil {
			return err
		}
		return os.WriteFile(destination, data, info.Mode().Perm())
	})
}

// setManifestFallback rewrites the fallback fields of a manifest so the version chain can be followed. fallbackPath
// is the absolute local path of the previous version bank.
func setManifestFallback(directory, fallbackVersion, fallbackPath string) error {
	absolute, err := filepath.Abs(fallbackPath)
	if err != nil {
		return fmt.Errorf("resolve fallback path: %w", err)
	}
	fallbackPath = absolute
	manifestPath := filepath.Join(directory, "manifest.yaml")
	raw, err := os.ReadFile(manifestPath)
	if err != nil {
		return fmt.Errorf("read manifest: %w", err)
	}
	var parsed manifest
	if err := yaml.Unmarshal(raw, &parsed); err != nil {
		return fmt.Errorf("parse manifest: %w", err)
	}
	parsed.Meta.FallbackVersion = fallbackVersion
	parsed.Meta.FallbackPath = fallbackPath
	encoded, err := yaml.Marshal(&parsed)
	if err != nil {
		return fmt.Errorf("encode manifest: %w", err)
	}
	if err := os.WriteFile(manifestPath, encoded, 0o644); err != nil {
		return fmt.Errorf("write manifest: %w", err)
	}
	return nil
}

// compareVersions compares two x.y.z[-prerelease] version strings, answering -1, 0 or 1.
func compareVersions(left, right string) int {
	leftCore, leftPre, leftOK := splitVersion(left)
	rightCore, rightPre, rightOK := splitVersion(right)
	if !leftOK || !rightOK {
		return strings.Compare(strings.TrimSpace(left), strings.TrimSpace(right))
	}
	for index := 0; index < len(leftCore) || index < len(rightCore); index++ {
		var l, r int
		if index < len(leftCore) {
			l = leftCore[index]
		}
		if index < len(rightCore) {
			r = rightCore[index]
		}
		if l != r {
			if l < r {
				return -1
			}
			return 1
		}
	}
	if leftPre == rightPre {
		return 0
	}
	if leftPre == "" {
		return 1
	}
	if rightPre == "" {
		return -1
	}
	return comparePrerelease(leftPre, rightPre)
}

// splitVersion splits a version into numeric core parts and a prerelease suffix.
func splitVersion(value string) ([]int, string, bool) {
	trimmed := strings.TrimSpace(value)
	core := trimmed
	prerelease := ""
	if index := strings.Index(trimmed, "-"); index >= 0 {
		core = trimmed[:index]
		prerelease = trimmed[index+1:]
	}
	parts := strings.Split(core, ".")
	numbers := make([]int, 0, len(parts))
	for _, part := range parts {
		number, err := strconv.Atoi(part)
		if err != nil {
			return nil, "", false
		}
		numbers = append(numbers, number)
	}
	return numbers, prerelease, true
}

// comparePrerelease compares two semver prerelease strings.
func comparePrerelease(left, right string) int {
	leftParts := strings.Split(left, ".")
	rightParts := strings.Split(right, ".")
	for index := 0; index < len(leftParts) && index < len(rightParts); index++ {
		l, r := leftParts[index], rightParts[index]
		if l == r {
			continue
		}
		ln, lErr := strconv.Atoi(l)
		rn, rErr := strconv.Atoi(r)
		switch {
		case lErr == nil && rErr == nil:
			if ln < rn {
				return -1
			}
			return 1
		case lErr == nil:
			return -1
		case rErr == nil:
			return 1
		default:
			return strings.Compare(l, r)
		}
	}
	if len(leftParts) < len(rightParts) {
		return -1
	}
	if len(leftParts) > len(rightParts) {
		return 1
	}
	return 0
}

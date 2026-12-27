package serviceQuestionBankImpl

import (
	"bytes"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
	interConfig "github.com/wensboy/ticube/backend/internal/config"
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// defaultSyncConfig is the fallback sync configuration used when the service configuration omits the group. The
// source stays empty at the service level because each imported bank defaults it to its own import path.
func defaultSyncConfig() serviceQuestionBank.SyncConfig {
	return serviceQuestionBank.SyncConfig{
		Mode:          serviceQuestionBank.SyncModeAuto,
		AvailableMode: []string{serviceQuestionBank.SyncModeManual, serviceQuestionBank.SyncModeAuto},
		Source:        "",
		Interval:      "12 h",
		OverlayMode:   serviceQuestionBank.OverlayModeStacked,
		AvailableOverlayMode: []string{
			serviceQuestionBank.OverlayModeMerge,
			serviceQuestionBank.OverlayModeStacked,
			serviceQuestionBank.OverlayModeBackup,
		},
	}
}

// syncConfigRecordOf drops the service level option lists and keeps the per bank value fields.
func syncConfigRecordOf(config serviceQuestionBank.SyncConfig) syncConfigRecord {
	return syncConfigRecord{
		Mode:        config.Mode,
		Source:      config.Source,
		Interval:    config.Interval,
		OverlayMode: config.OverlayMode,
	}
}

// normaliseSyncRecord fills blank fields of a stored record from the defaults.
func normaliseSyncRecord(record, defaults syncConfigRecord) syncConfigRecord {
	if strings.TrimSpace(record.Mode) == "" {
		record.Mode = defaults.Mode
	}
	if strings.TrimSpace(record.Source) == "" {
		record.Source = defaults.Source
	}
	if strings.TrimSpace(record.Interval) == "" {
		record.Interval = defaults.Interval
	}
	if strings.TrimSpace(record.OverlayMode) == "" {
		record.OverlayMode = defaults.OverlayMode
	}
	return record
}

// localSourcePath answers the plain local filesystem path stored as a bank's sync source.
func localSourcePath(path string) string {
	return filepath.Clean(path)
}

// validateSourceResource checks a sync source: a plain local path or a proto resource path is accepted.
func validateSourceResource(value string) error {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return fmt.Errorf("sync source is empty")
	}
	if _, err := interConfig.NewResource(trimmed); err != nil {
		return err
	}
	return nil
}

// validateSyncConfig checks the service level sync configuration: option lists, mode membership, interval and source.
func validateSyncConfig(config serviceQuestionBank.SyncConfig) error {
	if len(config.AvailableMode) == 0 || !contains(config.AvailableMode, config.Mode) {
		return fmt.Errorf("sync mode %q is not in availableMode", config.Mode)
	}
	if len(config.AvailableOverlayMode) == 0 || !contains(config.AvailableOverlayMode, config.OverlayMode) {
		return fmt.Errorf("overlay mode %q is not in availableOverlayMode", config.OverlayMode)
	}
	if _, err := interConfig.ParseDuration(config.Interval); err != nil {
		return fmt.Errorf("sync interval: %w", err)
	}
	if strings.TrimSpace(config.Source) != "" {
		if err := validateSourceResource(config.Source); err != nil {
			return err
		}
	}
	return nil
}

// schemaProperty and orderedSchemaProperties keep the schema property order of the JSON document instead of letting
// encoding/json sort map keys alphabetically.
type schemaProperty struct {
	key   string
	value any
}

type orderedSchemaProperties []schemaProperty

// MarshalJSON writes the object entries in declaration order.
func (p orderedSchemaProperties) MarshalJSON() ([]byte, error) {
	var buffer bytes.Buffer
	buffer.WriteByte('{')
	for index, entry := range p {
		if index > 0 {
			buffer.WriteByte(',')
		}
		key, err := json.Marshal(entry.key)
		if err != nil {
			return nil, err
		}
		value, err := json.Marshal(entry.value)
		if err != nil {
			return nil, err
		}
		buffer.Write(key)
		buffer.WriteByte(':')
		buffer.Write(value)
	}
	buffer.WriteByte('}')
	return buffer.Bytes(), nil
}

// configSchemaOf builds the schema the configuration tab renders from the configured option lists. Properties follow
// the field order declared in default.json rather than alphabetical order.
func configSchemaOf(sync serviceQuestionBank.SyncConfig) map[string]any {
	modes := sync.AvailableMode
	if len(modes) == 0 {
		modes = defaultSyncConfig().AvailableMode
	}
	overlayModes := sync.AvailableOverlayMode
	if len(overlayModes) == 0 {
		overlayModes = defaultSyncConfig().AvailableOverlayMode
	}
	enabledWhenAuto := map[string]any{"key": "mode", "equals": serviceQuestionBank.SyncModeAuto}
	return map[string]any{
		"type": "object",
		"properties": orderedSchemaProperties{
			{key: "sync", value: map[string]any{
				"type":         "object",
				"title":        "Sync",
				"x-i18n-title": map[string]any{"zh-CN": "同步"},
				"properties": orderedSchemaProperties{
					{key: "mode", value: map[string]any{
						"type":         "string",
						"title":        "Mode",
						"x-i18n-title": map[string]any{"zh-CN": "同步模式"},
						"enum":         modes,
					}},
					{key: "source", value: map[string]any{
						"type":           "string",
						"title":          "Source",
						"x-i18n-title":   map[string]any{"zh-CN": "同步来源"},
						"x-enabled-when": enabledWhenAuto,
					}},
					{key: "interval", value: map[string]any{
						"type":           "string",
						"title":          "Interval",
						"x-i18n-title":   map[string]any{"zh-CN": "同步间隔"},
						"x-enabled-when": enabledWhenAuto,
						"x-units":        []string{"s", "m", "h", "d"},
						"x-number":       "^\\d+$",
					}},
					{key: "overlayMode", value: map[string]any{
						"type":           "string",
						"title":          "Overlay mode",
						"x-i18n-title":   map[string]any{"zh-CN": "覆盖模式"},
						"x-enabled-when": enabledWhenAuto,
						"enum":           overlayModes,
					}},
				},
			}},
		},
	}
}

// syncValuesOf answers the value map of the sync group.
func syncValuesOf(record syncConfigRecord) map[string]any {
	return map[string]any{
		"mode":        record.Mode,
		"source":      record.Source,
		"interval":    record.Interval,
		"overlayMode": record.OverlayMode,
	}
}

// bankConfigDocument assembles the schema, stored values and defaults of one bank's configuration.
func (s *QuestionBankService) bankConfigDocument(bank *bankRecord) serviceQuestionBank.BankConfigDto {
	return serviceQuestionBank.BankConfigDto{
		BankKey:  bank.meta.Key,
		Schema:   configSchemaOf(s.config.Config.Sync),
		Values:   map[string]map[string]any{"sync": syncValuesOf(bank.config)},
		Defaults: map[string]map[string]any{"sync": syncValuesOf(syncConfigRecordOf(s.config.Config.Sync))},
	}
}

// applySyncConfigValues merges the submitted sync values onto the stored record and validates every supplied field.
func applySyncConfigValues(
	existing syncConfigRecord,
	values map[string]any,
	syncConfig serviceQuestionBank.SyncConfig,
) (syncConfigRecord, error) {
	next := existing
	if raw, found := values["mode"]; found {
		mode, ok := raw.(string)
		if !ok || !contains(syncConfig.AvailableMode, mode) {
			return syncConfigRecord{}, interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
				Wrap(fmt.Errorf("unknown sync mode %v", raw))
		}
		next.Mode = mode
	}
	if raw, found := values["source"]; found {
		source, ok := raw.(string)
		if !ok || strings.TrimSpace(source) == "" {
			return syncConfigRecord{}, interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
				Wrap(fmt.Errorf("sync source must be a non empty string"))
		}
		source = strings.TrimSpace(source)
		if err := validateSourceResource(source); err != nil {
			return syncConfigRecord{}, interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).Wrap(err)
		}
		next.Source = source
	}
	if raw, found := values["interval"]; found {
		interval, ok := raw.(string)
		if !ok || strings.TrimSpace(interval) == "" {
			return syncConfigRecord{}, interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
				Wrap(fmt.Errorf("sync interval must be a non empty string"))
		}
		if _, err := interConfig.ParseDuration(interval); err != nil {
			return syncConfigRecord{}, interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).Wrap(err)
		}
		next.Interval = strings.TrimSpace(interval)
	}
	if raw, found := values["overlayMode"]; found {
		overlayMode, ok := raw.(string)
		if !ok || !contains(syncConfig.AvailableOverlayMode, overlayMode) {
			return syncConfigRecord{}, interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
				Wrap(fmt.Errorf("unknown overlay mode %v", raw))
		}
		next.OverlayMode = overlayMode
	}
	return next, nil
}

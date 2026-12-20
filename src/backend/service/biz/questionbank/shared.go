package serviceQuestionBankImpl

import (
	"fmt"
	"path/filepath"
	"strings"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
	"github.com/wensboy/ticube/backend/internal/config"
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// filepathAbs answers the absolute form of a path.
func filepathAbs(path string) (string, error) {
	return filepath.Abs(path)
}

// configKey is the subtree the service reads.
const configKey = "default.runtime.services.questionbank"

// documentNames are the four files every question directory holds, in the order the manifest names them.
var documentNames = []string{"preceding", "question", "following", "answer"}

// slug turns a name into a key: lower case ascii words joined by dashes.
func slug(name string) string {
	var builder strings.Builder
	lastDash := true
	for _, r := range strings.ToLower(name) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			builder.WriteRune(r)
			lastDash = false
		default:
			if !lastDash {
				builder.WriteByte('-')
				lastDash = true
			}
		}
	}
	return strings.Trim(builder.String(), "-")
}

// trimSlash drops the leading slash a manifest path carries: the paths are written from the bank root, and joining an
// absolute looking fragment would otherwise replace everything before it.
func trimSlash(path string) string {
	return strings.TrimPrefix(strings.TrimSpace(path), "/")
}

// sourceKey answers the key a source is addressed by: its slug, or a positional fallback when the name has no ascii.
func sourceKey(index int, name string) string {
	if key := slug(name); key != "" {
		return key
	}
	return "source-" + itoa(index+1)
}

// chunkKey answers the directory name of a question: its id slugged, or a positional fallback.
func chunkKey(index int, id string) string {
	if key := slug(id); key != "" {
		return key
	}
	return "qc-" + pad(index+1, 3)
}

// itoa is strconv.Itoa without the import, kept small because the only callers are the fallbacks above.
func itoa(value int) string {
	return strings.TrimLeft(pad(value, 1), " ")
}

// pad left pads value with zeros to width digits.
func pad(value, width int) string {
	text := ""
	for value > 0 {
		text = string(rune('0'+value%10)) + text
		value /= 10
	}
	if text == "" {
		text = "0"
	}
	for len(text) < width {
		text = "0" + text
	}
	return text
}

// resolvePath answers an absolute path for a manifest or configuration entry.
func resolvePath(root, relative string) string {
	if relative == "" {
		return root
	}
	return filepath.Join(root, trimSlash(relative))
}

// resolveLocalPath answers the absolute path on disk for a configured or supplied path.
//
// A value carrying local:// is resolved the same way the rest of the application resolves resources: the home prefix
// is expanded and the result is absolute. A plain path is treated as local as well, while an embedded or otherwise
// remote resource is refused because a bank has to live on disk.
func resolveLocalPath(value string) (string, error) {
	resource, err := config.NewResource(value)
	if err != nil {
		return "", err
	}
	if !resource.IsLocal() {
		return "", fmt.Errorf("path %q is not a local resource", value)
	}
	return resource.FsPath()
}

// mappedTitype applies the bank's map, answering the value as written when the map does not name it.
//
// A bank may spell a type several ways - single_choice, coding, code - while the code supports one spelling of each.
// An unmapped spelling is passed through rather than dropped: the parser checks the result against the configured
// standard set and reports an unknown type as a finding.
func mappedTitype(bank map[string]string, value string) string {
	if mapped, ok := bank[value]; ok && mapped != "" {
		return mapped
	}
	return value
}

// contains answers whether the list holds the value.
func contains(list []string, value string) bool {
	for _, entry := range list {
		if entry == value {
			return true
		}
	}
	return false
}

// analysisGroupPractice is the analysis group the practice figures are stored under.
const analysisGroupPractice = "practice"

// dbStateOf turns a service status into the enum question_bank_states stores.
func dbStateOf(status string) string {
	switch status {
	case "ok":
		return "success"
	case "partial":
		return "part"
	case "failed", "fail":
		return "fail"
	default:
		return "error"
	}
}

// statusOfDB reverses dbStateOf, so a row seeded by hand still answers the status the interface reads.
func statusOfDB(value string) string {
	switch value {
	case "success":
		return "ok"
	case "part":
		return "partial"
	default:
		return "failed"
	}
}

// requireUID trims and checks the owner a call acts for. A call without an owner cannot reach a bank row, since the
// question bank tables are scoped by users.uid.
func requireUID(uid string) (string, error) {
	value := strings.TrimSpace(uid)
	if value == "" {
		return "", interError.Retrieve(serviceQuestionBank.ErrKeyNotAuthenticated)
	}
	return value, nil
}

// ownerKey joins a user and a bank key into the index key. Two users may own banks with the same name, so the key
// alone would let one user shadow the other's entry.
func ownerKey(uid, bankKey string) string {
	return uid + "\x00" + bankKey
}

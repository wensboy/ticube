package serviceQuestionBankImpl

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
)

// manifest is the structure of manifest.yaml a directory bank carries.
//
// Named meta fields are parsed field by field; the extra map keeps the additional metadata as it was written, which
// is what the interface renders in its extra table.
type manifest struct {
	Meta     manifestMeta      `yaml:"meta"`
	Qtypes   map[string]string `yaml:"qtypes,omitempty"`
	QSources manifestQSources  `yaml:"qsources"`
}

type manifestMeta struct {
	Name            string         `yaml:"name"`
	Description     string         `yaml:"description,omitempty"`
	Version         string         `yaml:"version,omitempty"`
	FallbackVersion string         `yaml:"fallbackVersion,omitempty"`
	FallbackPath    string         `yaml:"fallbackPath,omitempty"`
	Author          string         `yaml:"author,omitempty"`
	Tags            []string       `yaml:"tags,omitempty"`
	Extra           map[string]any `yaml:"extra,omitempty"`
}

type manifestQSources struct {
	Path    string           `yaml:"path"`
	Sources []manifestSource `yaml:"sources"`
}

type manifestSource struct {
	Name         string               `yaml:"name"`
	Path         string               `yaml:"path"`
	Description  string               `yaml:"description,omitempty"`
	Qtype        string               `yaml:"qtype"`
	QChunks      []manifestChunk      `yaml:"qchunks"`
	QChunkGroups []manifestChunkGroup `yaml:"qchunkGroups,omitempty"`
}

type manifestChunk struct {
	ID        string `yaml:"id"`
	Group     string `yaml:"group,omitempty"`
	Path      string `yaml:"path"`
	Assets    string `yaml:"assets,omitempty"`
	Preceding string `yaml:"preceding,omitempty"`
	Question  string `yaml:"quetion,omitempty"`
	Following string `yaml:"following,omitempty"`
	Answer    string `yaml:"answer,omitempty"`
}

type manifestChunkGroup struct {
	ID          string                `yaml:"id"`
	Path        string                `yaml:"path"`
	Description string                `yaml:"description,omitempty"`
	QChunk      manifestChunkOverride `yaml:"qchunk"`
}

type manifestChunkOverride struct {
	Assets    string `yaml:"assets,omitempty"`
	Preceding string `yaml:"preceding,omitempty"`
	Question  string `yaml:"quetion,omitempty"`
	Following string `yaml:"following,omitempty"`
	Answer    string `yaml:"answer,omitempty"`
}

// applyChunkGroup folds the group's qchunk override onto one chunk of that group. The group wins for every field it
// names, which is how a chunk group shares resources or documents across its chunks.
func applyChunkGroup(chunk manifestChunk, groups map[string]manifestChunkGroup) manifestChunk {
	if chunk.Group == "" {
		return chunk
	}
	group, found := groups[chunk.Group]
	if !found {
		return chunk
	}
	if strings.TrimSpace(group.QChunk.Assets) != "" {
		chunk.Assets = group.QChunk.Assets
	}
	if strings.TrimSpace(group.QChunk.Preceding) != "" {
		chunk.Preceding = group.QChunk.Preceding
	}
	if strings.TrimSpace(group.QChunk.Question) != "" {
		chunk.Question = group.QChunk.Question
	}
	if strings.TrimSpace(group.QChunk.Following) != "" {
		chunk.Following = group.QChunk.Following
	}
	if strings.TrimSpace(group.QChunk.Answer) != "" {
		chunk.Answer = group.QChunk.Answer
	}
	return chunk
}

// documentPaths remembers the relative file names a chunk declared in the manifest.
type documentPaths struct {
	preceding string
	question  string
	following string
	answer    string
}

// bankRecord is one parsed bank object: its meta, its controls and every source it declares.
type bankRecord struct {
	id     int64
	uid    string
	meta   serviceQuestionBank.BankMetaDto
	config syncConfigRecord
	// lastSync is the moment of the latest sync attempt, loaded from the analysis history at start up.
	lastSync time.Time
	// sources are the sources in manifest order, which is the order the interface lists them in.
	sources []*sourceRecord
	// findings are the problems the last parse found; an empty list means the bank passed.
	findings []serviceQuestionBank.VerifyFindingDto
	// the remaining fields keep the manifest layout so a round trip can rebuild it.
	qtypes       map[string]string
	qsourcesPath string
}

// sourceRecord is one question source of a bank.
type sourceRecord struct {
	dbID        int64
	key         string
	name        string
	description string
	qtype       string
	path        string
	chunks      []*chunkRecord
	groups      []manifestChunkGroup
}

// chunkRecord is one question: its four documents as the JSON text they are stored as, and the marks a reader puts on
// it. The marks are the only part that changes while the application runs; everything else is what the disk said.
type chunkRecord struct {
	dbID          int64
	id            string
	qtype         string
	question      string
	preceding     string
	prompt        string
	following     string
	answer        string
	collected     bool
	marked        bool
	lastPracticed string
	practiceCount int

	group         string
	assets        string
	path          string
	documentPaths documentPaths
}

// DirectoryParser implements serviceQuestionBank.Parser for the directory layout: manifest.yaml at the root, each
// source under qsources/<source>, each question chunk under the source with its four documents side by side.
type DirectoryParser struct {
	verify serviceQuestionBank.VerifyConfig
	qtypes map[string]struct{}
}

var _ serviceQuestionBank.Parser[*bankRecord] = (*DirectoryParser)(nil)

// NewDirectoryParser builds the directory parser with the rules a bank is checked against.
func NewDirectoryParser(verify serviceQuestionBank.VerifyConfig, qtypes map[string]struct{}) *DirectoryParser {
	return &DirectoryParser{verify: verify, qtypes: qtypes}
}

// Serialize implements serviceQuestionBank.Parser: it reads a bank directory into a bank object, together with the
// findings a verification would report.
//
// A bank that cannot be read at all answers an error; a bank that reads but breaks a rule answers a record with
// findings. That split is what lets an import succeed for a bank with one bad question: the reader can still open it
// and see which question is broken.
func (p *DirectoryParser) Serialize(source string) (*bankRecord, error) {
	info, err := os.Stat(source)
	if err != nil {
		return nil, fmt.Errorf("open bank directory: %w", err)
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("bank path is not a directory: %s", source)
	}

	raw, err := os.ReadFile(filepath.Join(source, "manifest.yaml"))
	if err != nil {
		return nil, fmt.Errorf("read manifest: %w", err)
	}

	var parsed manifest
	if err := yaml.Unmarshal(raw, &parsed); err != nil {
		return nil, fmt.Errorf("parse manifest: %w", err)
	}

	extra := parsed.Meta.Extra
	if extra == nil {
		extra = map[string]any{}
	}

	record := &bankRecord{
		meta: serviceQuestionBank.BankMetaDto{
			Key:             slug(parsed.Meta.Name),
			Name:            parsed.Meta.Name,
			Description:     parsed.Meta.Description,
			Version:         parsed.Meta.Version,
			FallbackVersion: parsed.Meta.FallbackVersion,
			FallbackPath:    parsed.Meta.FallbackPath,
			Author:          parsed.Meta.Author,
			Tags:            parsed.Meta.Tags,
			Path:            source,
			Extra:           extra,
			SyncStatus:      serviceQuestionBank.StatusSuccess,
			VerifyStatus:    serviceQuestionBank.StatusSuccess,
		},
		qtypes:       parsed.Qtypes,
		qsourcesPath: parsed.QSources.Path,
	}

	if record.meta.Key == "" {
		// A name with no ascii still has to be addressable: the directory it lives in is the next best thing.
		record.meta.Key = slug(filepath.Base(source))
	}
	if record.meta.Name == "" {
		record.findings = append(record.findings, serviceQuestionBank.VerifyFindingDto{
			Scope:   "manifest",
			Message: "meta.name is empty",
		})
	}

	// The sources live under the bank root plus the manifest's own path, and each source adds its own.
	sourcesRoot := resolvePath(source, parsed.QSources.Path)

	for sourceIndex, source := range parsed.QSources.Sources {
		entry := &sourceRecord{
			key:         sourceKey(sourceIndex, source.Name),
			name:        source.Name,
			description: plainDescription(source.Description),
			qtype:       mappedQtype(parsed.Qtypes, source.Qtype),
			path:        source.Path,
			groups:      source.QChunkGroups,
		}

		if _, known := p.qtypes[entry.qtype]; !known {
			record.findings = append(record.findings, serviceQuestionBank.VerifyFindingDto{
				Scope:   "source",
				Key:     entry.key,
				Message: fmt.Sprintf("unknown qtype %q", entry.qtype),
			})
		}

		sourceRoot := resolvePath(sourcesRoot, source.Path)
		seen := map[string]bool{}
		groups := make(map[string]manifestChunkGroup, len(source.QChunkGroups))
		for _, group := range source.QChunkGroups {
			if group.ID != "" {
				groups[group.ID] = group
			}
		}

		for _, rawChunk := range source.QChunks {
			// A group's qchunk overrides the fields it names on every chunk in that group; the chunk keeps the rest.
			chunk := applyChunkGroup(rawChunk, groups)
			if seen[chunk.ID] {
				record.findings = append(record.findings, serviceQuestionBank.VerifyFindingDto{
					Scope:   "chunk",
					Key:     chunk.ID,
					Message: "duplicate question id",
				})
			}
			seen[chunk.ID] = true

			chunkRoot := resolvePath(sourceRoot, chunk.Path)
			documents := map[string]string{}
			relativePaths := map[string]string{
				"preceding": chunk.Preceding,
				"question":  chunk.Question,
				"following": chunk.Following,
				"answer":    chunk.Answer,
			}
			for _, name := range documentNames {
				relative := relativePaths[name]
				if relative == "" {
					continue
				}
				text, readErr := os.ReadFile(resolvePath(chunkRoot, relative))
				if readErr != nil {
					record.findings = append(record.findings, serviceQuestionBank.VerifyFindingDto{
						Scope:   "chunk",
						Key:     chunk.ID,
						Message: fmt.Sprintf("cannot read %s document: %v", name, readErr),
					})
					continue
				}
				if p.verify.RequireDocumentJSON && !isJSON(text) {
					record.findings = append(record.findings, serviceQuestionBank.VerifyFindingDto{
						Scope:   "chunk",
						Key:     chunk.ID,
						Message: fmt.Sprintf("%s document is not JSON", name),
					})
				}
				documents[name] = string(text)
			}

			for _, name := range p.verify.RequiredDocuments {
				if strings.TrimSpace(documents[name]) == "" {
					record.findings = append(record.findings, serviceQuestionBank.VerifyFindingDto{
						Scope:   "chunk",
						Key:     chunk.ID,
						Message: fmt.Sprintf("missing %s document", name),
					})
				}
			}

			entry.chunks = append(entry.chunks, &chunkRecord{
				id:        chunk.ID,
				qtype:     entry.qtype,
				question:  firstText(documents["question"]),
				preceding: documents["preceding"],
				prompt:    documents["question"],
				following: documents["following"],
				answer:    documents["answer"],
				group:     chunk.Group,
				assets:    chunk.Assets,
				path:      chunk.Path,
				documentPaths: documentPaths{
					preceding: chunk.Preceding,
					question:  chunk.Question,
					following: chunk.Following,
					answer:    chunk.Answer,
				},
			})
		}

		record.sources = append(record.sources, entry)
	}

	record.meta.Sources = len(record.sources)
	for _, source := range record.sources {
		record.meta.Chunks += len(source.chunks)
	}

	record.meta.VerifyStatus = verifyStatus(record.findings)
	record.findings = dedupeFindings(record.findings)

	return record, nil
}

// Deserialize implements serviceQuestionBank.Parser: it rebuilds the directory layout from a bank object.
func (p *DirectoryParser) Deserialize(bank *bankRecord, target string) error {
	if bank == nil {
		return fmt.Errorf("bank object is nil")
	}
	if strings.TrimSpace(target) == "" {
		return fmt.Errorf("target directory is required")
	}
	if err := os.MkdirAll(target, 0o755); err != nil {
		return fmt.Errorf("create bank directory: %w", err)
	}

	// The manifest is rebuilt from the object first; the same layout then drives where every document is written.
	layout := manifestFor(bank)
	encoded, err := yaml.Marshal(&layout)
	if err != nil {
		return fmt.Errorf("encode manifest: %w", err)
	}
	if err := os.WriteFile(filepath.Join(target, "manifest.yaml"), encoded, 0o644); err != nil {
		return fmt.Errorf("write manifest: %w", err)
	}

	sourcesRoot := resolvePath(target, layout.QSources.Path)
	for sourceIndex, source := range bank.sources {
		sourceLayout := layout.QSources.Sources[sourceIndex]
		sourceRoot := resolvePath(sourcesRoot, sourceLayout.Path)
		if err := os.MkdirAll(sourceRoot, 0o755); err != nil {
			return fmt.Errorf("create source directory: %w", err)
		}

		for chunkIndex, chunk := range source.chunks {
			chunkLayout := sourceLayout.QChunks[chunkIndex]
			chunkRoot := resolvePath(sourceRoot, chunkLayout.Path)
			if err := os.MkdirAll(chunkRoot, 0o755); err != nil {
				return fmt.Errorf("create question directory: %w", err)
			}

			documents := map[string]string{
				"preceding": chunk.preceding,
				"question":  chunk.prompt,
				"following": chunk.following,
				"answer":    chunk.answer,
			}
			relativePaths := map[string]string{
				"preceding": chunkLayout.Preceding,
				"question":  chunkLayout.Question,
				"following": chunkLayout.Following,
				"answer":    chunkLayout.Answer,
			}
			for _, name := range documentNames {
				text := documents[name]
				relative := relativePaths[name]
				if strings.TrimSpace(text) == "" || relative == "" {
					continue
				}
				destination := resolvePath(chunkRoot, relative)
				if err := os.MkdirAll(filepath.Dir(destination), 0o755); err != nil {
					return fmt.Errorf("create document directory: %w", err)
				}
				if err := os.WriteFile(destination, []byte(text), 0o644); err != nil {
					return fmt.Errorf("write %s of %s: %w", name, chunk.id, err)
				}
			}
		}
	}
	return nil
}

// manifestFor rebuilds the manifest a bank object describes.
//
// Layout fields come from the object rather than from a fixed template: a source or chunk keeps the path the manifest
// declared, and a document that carries content gets the conventional file name when the declaration left it blank.
func manifestFor(bank *bankRecord) manifest {
	layout := manifest{
		Meta: manifestMeta{
			Name:            bank.meta.Name,
			Description:     bank.meta.Description,
			Version:         bank.meta.Version,
			FallbackVersion: bank.meta.FallbackVersion,
			FallbackPath:    bank.meta.FallbackPath,
			Author:          bank.meta.Author,
			Tags:            bank.meta.Tags,
			Extra:           bank.meta.Extra,
		},
		Qtypes: bank.qtypes,
		QSources: manifestQSources{
			Path:    bank.qsourcesPath,
			Sources: make([]manifestSource, 0, len(bank.sources)),
		},
	}
	if strings.TrimSpace(layout.QSources.Path) == "" {
		layout.QSources.Path = "/qsources"
	}

	for sourceIndex, source := range bank.sources {
		sourcePath := source.path
		if strings.TrimSpace(sourcePath) == "" {
			sourcePath = "/" + sourceKey(sourceIndex, source.name)
		}
		sourceLayout := manifestSource{
			Name:         source.name,
			Path:         sourcePath,
			Description:  source.description,
			Qtype:        source.qtype,
			QChunks:      make([]manifestChunk, 0, len(source.chunks)),
			QChunkGroups: source.groups,
		}

		for chunkIndex, chunk := range source.chunks {
			chunkPath := chunk.path
			if strings.TrimSpace(chunkPath) == "" {
				chunkPath = "/" + chunkKey(chunkIndex, chunk.id)
			}
			chunkLayout := manifestChunk{
				ID:        chunk.id,
				Group:     chunk.group,
				Path:      chunkPath,
				Assets:    chunk.assets,
				Preceding: documentPath(chunk.documentPaths.preceding, chunk.preceding, "preceding"),
				Question:  documentPath(chunk.documentPaths.question, chunk.prompt, "question"),
				Following: documentPath(chunk.documentPaths.following, chunk.following, "following"),
				Answer:    documentPath(chunk.documentPaths.answer, chunk.answer, "answer"),
			}
			sourceLayout.QChunks = append(sourceLayout.QChunks, chunkLayout)
		}
		layout.QSources.Sources = append(layout.QSources.Sources, sourceLayout)
	}
	return layout
}

// plainDescription trims a source description and drops the redundant surrounding quotes a manifest block scalar often
// keeps, so the interface and the database store the readable text rather than a quoted literal.
func plainDescription(value string) string {
	trimmed := strings.TrimSpace(value)
	if len(trimmed) >= 2 {
		first, last := trimmed[0], trimmed[len(trimmed)-1]
		if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
			trimmed = strings.TrimSpace(trimmed[1 : len(trimmed)-1])
		}
	}
	return trimmed
}

// documentPath keeps the path the manifest declared, falling back to the conventional name when content needs a file.
func documentPath(declared, content, name string) string {
	if strings.TrimSpace(declared) != "" {
		return declared
	}
	if strings.TrimSpace(content) == "" {
		return ""
	}
	return "/" + name + ".json"
}

// isJSON answers whether the text parses as a JSON document.
func isJSON(text []byte) bool {
	var node any
	return json.Unmarshal(text, &node) == nil
}

// firstText answers the first text of a ProseMirror document, which is what a list row prints.
//
// The documents are read as generic JSON rather than as a typed tree: they are the editor's format, and the only part
// the row needs is the first words of the stem.
func firstText(document string) string {
	if document == "" {
		return ""
	}
	var node any
	if err := json.Unmarshal([]byte(document), &node); err != nil {
		return ""
	}
	return strings.TrimSpace(findText(node))
}

// findText walks a document until it finds a text node, depth first, left to right.
func findText(node any) string {
	switch value := node.(type) {
	case map[string]any:
		if text, ok := value["text"].(string); ok {
			return text
		}
		if children, ok := value["content"].([]any); ok {
			for _, child := range children {
				if found := findText(child); found != "" {
					return found
				}
			}
		}
	case []any:
		for _, child := range value {
			if found := findText(child); found != "" {
				return found
			}
		}
	}
	return ""
}

// verifyStatus turns the findings into the numeric badge the interface prints: success with none, partial otherwise.
func verifyStatus(findings []serviceQuestionBank.VerifyFindingDto) int {
	if len(findings) == 0 {
		return serviceQuestionBank.StatusSuccess
	}
	return serviceQuestionBank.StatusPartial
}

// dedupeFindings drops the repeats a bank with several missing documents produces for the same question.
func dedupeFindings(findings []serviceQuestionBank.VerifyFindingDto) []serviceQuestionBank.VerifyFindingDto {
	seen := map[string]bool{}
	out := make([]serviceQuestionBank.VerifyFindingDto, 0, len(findings))
	for _, finding := range findings {
		key := finding.Scope + "\x00" + finding.Key + "\x00" + finding.Message
		if seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, finding)
	}
	return out
}

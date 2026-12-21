package serviceQuestionBankImpl

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
)

// testParser builds the directory parser with the same rules the service runs with.
func testParser() *DirectoryParser {
	keys := []string{"single.choice", "multiple.choice", "judgement.choice", "fill", "descriptive", "program"}
	qtypes := make(map[string]struct{}, len(keys))
	for _, qtype := range keys {
		qtypes[qtype] = struct{}{}
	}
	return NewDirectoryParser(serviceQuestionBank.VerifyConfig{
		RequiredDocuments:   documentNames,
		RequireDocumentJSON: true,
	}, qtypes)
}

// TestDirectoryParserRoundTrip checks that the directory parser serializes a bank into an object and deserializes that
// object back into an equivalent directory tree.
func TestDirectoryParserRoundTrip(t *testing.T) {
	source := exampleBank(t)
	parser := testParser()

	first, err := parser.Serialize(source)
	if err != nil {
		t.Fatalf("serialize example bank: %v", err)
	}
	if len(first.sources) != 5 || first.meta.Chunks != 8 {
		t.Fatalf("serialized bank = %d sources, %d chunks", len(first.sources), first.meta.Chunks)
	}

	target := filepath.Join(t.TempDir(), "rebuilt")
	if err := parser.Deserialize(first, target); err != nil {
		t.Fatalf("deserialize bank: %v", err)
	}
	if _, err := os.Stat(filepath.Join(target, "manifest.yaml")); err != nil {
		t.Fatalf("manifest was not written: %v", err)
	}

	second, err := parser.Serialize(target)
	if err != nil {
		t.Fatalf("serialize rebuilt bank: %v", err)
	}

	// The root path is the one field that must change: it names where the structure was read from.
	expected := *first
	actual := *second
	expected.meta.Path = ""
	actual.meta.Path = ""
	if !reflect.DeepEqual(expected.meta, actual.meta) {
		t.Errorf("meta changed:\nfirst  = %+v\nsecond = %+v", expected.meta, actual.meta)
	}
	if !reflect.DeepEqual(expected.config, actual.config) {
		t.Errorf("config changed: %+v vs %+v", expected.config, actual.config)
	}
	if !reflect.DeepEqual(expected.qtypes, actual.qtypes) {
		t.Errorf("qtypes changed: %v vs %v", expected.qtypes, actual.qtypes)
	}
	if expected.qsourcesPath != actual.qsourcesPath {
		t.Errorf("qsources path changed: %q vs %q", expected.qsourcesPath, actual.qsourcesPath)
	}
	if len(expected.sources) != len(actual.sources) {
		t.Fatalf("source count changed: %d vs %d", len(expected.sources), len(actual.sources))
	}
	for index, source := range expected.sources {
		rebuilt := actual.sources[index]
		if source.key != rebuilt.key || source.name != rebuilt.name || source.path != rebuilt.path ||
			source.description != rebuilt.description || source.qtype != rebuilt.qtype {
			t.Errorf("source %d changed:\nfirst  = %+v\nsecond = %+v", index, *source, *rebuilt)
		}
		if !reflect.DeepEqual(source.groups, rebuilt.groups) {
			t.Errorf("source %d groups changed: %+v vs %+v", index, source.groups, rebuilt.groups)
		}
		if len(source.chunks) != len(rebuilt.chunks) {
			t.Fatalf("source %s chunks changed: %d vs %d", source.key, len(source.chunks), len(rebuilt.chunks))
		}
		for position, chunk := range source.chunks {
			other := rebuilt.chunks[position]
			if *chunk != *other {
				t.Errorf("chunk %s/%s changed:\nfirst  = %+v\nsecond = %+v", source.key, chunk.id, *chunk, *other)
			}
		}
	}

	// The documents are written byte for byte, so a rebuilt bank opens exactly as the original did.
	for _, source := range second.sources {
		for _, chunk := range source.chunks {
			if chunk.prompt == "" || chunk.answer == "" {
				t.Errorf("%s/%s lost a document after the round trip", source.key, chunk.id)
			}
		}
	}
}

// TestDirectoryParserRejectsMissingManifest checks that a directory that is not a bank answers an error instead of an
// empty object.
func TestDirectoryParserRejectsMissingManifest(t *testing.T) {
	if _, err := testParser().Serialize(t.TempDir()); err == nil {
		t.Fatal("directory without manifest serialized without error")
	}
}

// TestDirectoryParserPreservesExtraMeta checks that a bank's own metadata keys survive a round trip through the
// manifest, since the format allows arbitrary kv pairs under meta.
func TestDirectoryParserPreservesExtraMeta(t *testing.T) {
	source := copyBank(t, exampleBank(t))
	manifestPath := filepath.Join(source, "manifest.yaml")
	content, err := os.ReadFile(manifestPath)
	if err != nil {
		t.Fatalf("read manifest: %v", err)
	}
	updated := strings.Replace(string(content), "  extra:\n", "  extra:\n    catalog: \"custom\"\n", 1)
	if updated == string(content) {
		t.Fatal("example manifest does not carry the expected extra section")
	}
	if err := os.WriteFile(manifestPath, []byte(updated), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
	}

	parser := testParser()
	first, err := parser.Serialize(source)
	if err != nil {
		t.Fatalf("serialize bank: %v", err)
	}
	if first.meta.Extra["catalog"] != "custom" {
		t.Fatalf("extra meta was not read: %+v", first.meta.Extra)
	}

	target := filepath.Join(t.TempDir(), "rebuilt")
	if err := parser.Deserialize(first, target); err != nil {
		t.Fatalf("deserialize bank: %v", err)
	}
	second, err := parser.Serialize(target)
	if err != nil {
		t.Fatalf("serialize rebuilt bank: %v", err)
	}
	if !reflect.DeepEqual(second.meta.Extra, first.meta.Extra) {
		t.Errorf("extra meta changed: %v vs %v", first.meta.Extra, second.meta.Extra)
	}
}

// TestDirectoryParserReadsManifestFormat checks that the named meta fields, the extra metadata map and the top level
// qtypes map are read from the manifest layout the example bank ships, and that a chunk group's qchunk override wins
// over the fields the chunk declares itself.
func TestDirectoryParserReadsManifestFormat(t *testing.T) {
	bank, err := testParser().Serialize(exampleBank(t))
	if err != nil {
		t.Fatalf("serialize example bank: %v", err)
	}

	if bank.meta.Version != "1.0.0" || bank.meta.Author != "wens" {
		t.Errorf("version/author = %q/%q", bank.meta.Version, bank.meta.Author)
	}
	if bank.meta.Extra["created_time"] != "2026-12-03 20:26:12+08:00" {
		t.Errorf("extra created_time = %v", bank.meta.Extra["created_time"])
	}
	if bank.qtypes["single_choice"] != "single.choice" {
		t.Errorf("qtypes single_choice = %q", bank.qtypes["single_choice"])
	}
	if len(bank.sources) == 0 || len(bank.sources[0].chunks) == 0 {
		t.Fatalf("sources = %d", len(bank.sources))
	}
	// QC-001 declares /qc-001/assets while its group overrides assets to /assets; the group wins.
	if got := bank.sources[0].chunks[0].assets; got != "/assets" {
		t.Errorf("chunk assets = %q, want group override /assets", got)
	}
}

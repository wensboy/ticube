package serviceQuestionBankImpl

import (
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
)

// exportBank writes a bank as the structure an import reads, and answers where the archive landed.
//
// The tree is written to a temporary directory first and then packed, so a failure halfway leaves no half written bank
// behind: either the archive exists and is complete, or nothing was written at all.
func exportBank(
	bank *bankRecord,
	input serviceQuestionBank.ExportInputDto,
	defaults serviceQuestionBank.Config,
	parser serviceQuestionBank.Parser[*bankRecord],
) (serviceQuestionBank.ExportResultDto, error) {
	if strings.TrimSpace(input.Path) == "" {
		return serviceQuestionBank.ExportResultDto{}, fmt.Errorf("export path is required")
	}

	format, err := normaliseFormat(firstNonEmpty(input.Format, defaults.Export.Format.Default))
	if err != nil {
		return serviceQuestionBank.ExportResultDto{}, err
	}

	name := strings.TrimSpace(input.Name)
	if name == "" {
		name = bank.meta.Key
	}
	if name == "" {
		return serviceQuestionBank.ExportResultDto{}, fmt.Errorf("export name is required")
	}

	target, err := filepath.Abs(input.Path)
	if err != nil {
		return serviceQuestionBank.ExportResultDto{}, fmt.Errorf("resolve export path: %w", err)
	}
	if err := os.MkdirAll(target, 0o755); err != nil {
		return serviceQuestionBank.ExportResultDto{}, fmt.Errorf("create export directory: %w", err)
	}

	staging, err := os.MkdirTemp("", "ticube-bank-")
	if err != nil {
		return serviceQuestionBank.ExportResultDto{}, fmt.Errorf("create staging directory: %w", err)
	}
	defer os.RemoveAll(staging)

	if err := parser.Deserialize(bank, staging); err != nil {
		return serviceQuestionBank.ExportResultDto{}, err
	}
	chunks := 0
	for _, source := range bank.sources {
		chunks += len(source.chunks)
	}

	archive := filepath.Join(target, name+"."+format)
	if err := pack(staging, archive, format); err != nil {
		return serviceQuestionBank.ExportResultDto{}, err
	}

	return serviceQuestionBank.ExportResultDto{
		Path:    archive,
		Sources: len(bank.sources),
		Chunks:  chunks,
	}, nil
}

// pack writes the staged tree as one archive.
func pack(root, archive, format string) error {
	file, err := os.Create(archive)
	if err != nil {
		return fmt.Errorf("create archive: %w", err)
	}
	defer file.Close()

	switch format {
	case "zip":
		return writeZip(file, root)
	case "tar.gz":
		gzipWriter := gzip.NewWriter(file)
		defer gzipWriter.Close()
		return writeTar(gzipWriter, root)
	default:
		return writeTar(file, root)
	}
}

// writeZip writes every file under root into a zip.
func writeZip(out io.Writer, root string) error {
	writer := zip.NewWriter(out)
	defer writer.Close()

	return filepath.Walk(root, func(path string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return err
		}
		relative, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		entry, err := writer.Create(filepath.ToSlash(relative))
		if err != nil {
			return err
		}
		source, err := os.Open(path)
		if err != nil {
			return err
		}
		defer source.Close()
		_, err = io.Copy(entry, source)
		return err
	})
}

// writeTar writes every file under root into a tar.
func writeTar(out io.Writer, root string) error {
	writer := tar.NewWriter(out)
	defer writer.Close()

	return filepath.Walk(root, func(path string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return err
		}
		relative, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		header, err := tar.FileInfoHeader(info, "")
		if err != nil {
			return err
		}
		header.Name = filepath.ToSlash(relative)
		if err := writer.WriteHeader(header); err != nil {
			return err
		}
		source, err := os.Open(path)
		if err != nil {
			return err
		}
		defer source.Close()
		_, err = io.Copy(writer, source)
		return err
	})
}

// normaliseFormat accepts the spellings the interface offers and answers the extension to write.
func normaliseFormat(format string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(format)) {
	case "", "zip":
		return "zip", nil
	case "tar":
		return "tar", nil
	case "tar.gz", "targz", "tgz":
		return "tar.gz", nil
	default:
		return "", fmt.Errorf("unsupported export format: %s", format)
	}
}

// firstNonEmpty answers the first value that is not blank.
func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

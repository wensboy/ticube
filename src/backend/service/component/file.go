package serviceComponentImpl

import (
	"encoding/base64"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	serviceComponent "github.com/wensboy/ticube/backend/domain/service/component"
)

// mimeTypes maps the extensions a caller may ask for onto the media type the page renders them with.
//
// The table is small on purpose: a chooser that accepts an extension nobody renders is a file the interface can do
// nothing with. An extension outside the table is refused rather than guessed at.
var mimeTypes = map[string]string{
	"svg":  "image/svg+xml",
	"png":  "image/png",
	"jpg":  "image/jpeg",
	"jpeg": "image/jpeg",
	"webp": "image/webp",
	"gif":  "image/gif",
}

// PickFile implements serviceComponent.Client.
//
// The file travels back as a data URL: the page cannot read the path, and an image element cannot render a path the
// web view was never granted access to. Reading it here is also what lets the size cap and the extension check happen
// before a single byte reaches the page.
func (s *ComponentService) PickFile(input serviceComponent.PickFileInputDto) (serviceComponent.PickFileResultDto, error) {
	extensions, err := normaliseExtensions(input.Extensions)
	if err != nil {
		return serviceComponent.PickFileResultDto{}, err
	}

	app := application.Get()
	if app == nil {
		return serviceComponent.PickFileResultDto{}, fmt.Errorf("no application is running")
	}

	title := input.Title
	if title == "" {
		title = fileTitle
	}

	chooser := app.Dialog.OpenFile().
		SetTitle(title).
		CanChooseDirectories(false).
		CanChooseFiles(true).
		CanCreateDirectories(false)

	// One filter per extension keeps the chooser's list readable, and the patterns are what it actually matches on.
	for _, extension := range extensions {
		chooser = chooser.AddFilter(strings.ToUpper(extension)+" files", "*."+extension)
	}

	path, err := chooser.PromptForSingleSelection()
	if err != nil {
		return serviceComponent.PickFileResultDto{}, fmt.Errorf("open file chooser: %w", err)
	}
	if path == "" {
		// The reader dismissed the chooser: an empty answer, not a failure.
		return serviceComponent.PickFileResultDto{}, nil
	}

	extension := strings.TrimPrefix(strings.ToLower(filepath.Ext(path)), ".")
	if !containsExtension(extensions, extension) {
		return serviceComponent.PickFileResultDto{}, fmt.Errorf("chosen file is not one of %s", strings.Join(extensions, ", "))
	}

	info, err := os.Stat(path)
	if err != nil {
		return serviceComponent.PickFileResultDto{}, fmt.Errorf("stat chosen file: %w", err)
	}
	if input.MaxBytes > 0 && info.Size() > input.MaxBytes {
		return serviceComponent.PickFileResultDto{}, fmt.Errorf("chosen file is larger than %d bytes", input.MaxBytes)
	}

	data, err := os.ReadFile(path)
	if err != nil {
		return serviceComponent.PickFileResultDto{}, fmt.Errorf("read chosen file: %w", err)
	}

	mime := mimeTypes[extension]
	return serviceComponent.PickFileResultDto{
		Path:    path,
		Name:    filepath.Base(path),
		Mime:    mime,
		DataURL: "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data),
	}, nil
}

// normaliseExtensions answers the extension list a caller may ask for, refusing one the interface cannot render.
func normaliseExtensions(requested []string) ([]string, error) {
	if len(requested) == 0 {
		return nil, fmt.Errorf("no file extension was requested")
	}

	out := make([]string, 0, len(requested))
	for _, raw := range requested {
		extension := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(raw)), ".")
		if extension == "" {
			continue
		}
		if _, known := mimeTypes[extension]; !known {
			return nil, fmt.Errorf("unsupported file extension: %s", extension)
		}
		out = append(out, extension)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("no file extension was requested")
	}
	return out, nil
}

// containsExtension answers whether the list holds the extension.
func containsExtension(list []string, value string) bool {
	for _, entry := range list {
		if entry == value {
			return true
		}
	}
	return false
}

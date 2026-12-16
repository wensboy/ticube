package serviceComponentImpl

import (
	"fmt"

	"github.com/wailsapp/wails/v3/pkg/application"

	domainService "github.com/wensboy/lightpc/backend/domain/service"
	serviceComponent "github.com/wensboy/lightpc/backend/domain/service/component"
)

var (
	_ domainService.Service   = (*ComponentService)(nil)
	_ serviceComponent.Client = (*ComponentService)(nil)
)

// ComponentService answers the calls the window cannot answer on its own.
//
// The service owns the native interactions and nothing else: no state, no database, no engine. It exists so the
// interface can reach a chooser the web view does not have, and so every such call has one place to land.
type ComponentService struct{}

// NewComponentService builds the service. It needs nothing from the service context, which is why Init only
// satisfies the lifecycle.
func NewComponentService() *ComponentService {
	return &ComponentService{}
}

// Group implements domainService.Service.
func (s *ComponentService) Group() string { return domainService.GroupComponent }

// Init implements domainService.Service.
func (s *ComponentService) Init(_ domainService.ServiceContext) error { return nil }

// Deinit implements domainService.Service.
func (s *ComponentService) Deinit() error { return nil }

// PickDirectory implements serviceComponent.Client.
//
// A browser file input cannot answer this: it hands the page a stand in for the path, while a feature that reads or
// writes a directory needs the path it can actually open.
func (s *ComponentService) PickDirectory() (string, error) {
	app := application.Get()
	if app == nil {
		return "", fmt.Errorf("no application is running")
	}

	path, err := app.Dialog.OpenFile().
		SetTitle(directoryTitle).
		CanChooseDirectories(true).
		CanChooseFiles(false).
		CanCreateDirectories(false).
		PromptForSingleSelection()
	if err != nil {
		return "", fmt.Errorf("open directory chooser: %w", err)
	}
	return path, nil
}

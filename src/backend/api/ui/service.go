package ui

import (
	"github.com/wailsapp/wails/v3/pkg/application"
	domainRuntime "github.com/wensboy/ticube/backend/domain/runtime"
	serviceUserImpl "github.com/wensboy/ticube/backend/service/biz/user"
	serviceComponentImpl "github.com/wensboy/ticube/backend/service/component"
	serviceGreetImpl "github.com/wensboy/ticube/backend/service/greet"
	serviceHelpImpl "github.com/wensboy/ticube/backend/service/help"
	serviceLogImpl "github.com/wensboy/ticube/backend/service/log"
	serviceNoticeImpl "github.com/wensboy/ticube/backend/service/notice"
	servicePerformanceImpl "github.com/wensboy/ticube/backend/service/performance"
	serviceSessionImpl "github.com/wensboy/ticube/backend/service/session"
	serviceSettingImpl "github.com/wensboy/ticube/backend/service/setting"
)

// RegisterService builds the services the UI talks to and exposes them to the front end.
func RegisterService(sr *domainRuntime.ServiceRuntime) application.Options {
	// lightpc internal services
	greetService := serviceGreetImpl.NewGreetService()
	settingService := serviceSettingImpl.NewSettingService()
	helpService := serviceHelpImpl.NewHelpService()
	sessionService := serviceSessionImpl.NewSessionService()
	logService := serviceLogImpl.NewLogService()
	noticeService := serviceNoticeImpl.NewNoticeService()
	performanceService := servicePerformanceImpl.NewPerformanceService()
	// componentService answers what the window cannot: the native interactions of the web view.
	componentService := serviceComponentImpl.NewComponentService()
	// ticube biz services
	userService := serviceUserImpl.NewUserService()
	sr.Register(greetService, settingService, helpService, sessionService, logService, noticeService, performanceService, componentService, userService)
	return application.Options{
		Services: []application.Service{
			application.NewService(greetService),
			application.NewService(settingService),
			application.NewService(helpService),
			application.NewService(sessionService),
			application.NewService(logService),
			application.NewService(noticeService),
			application.NewService(performanceService),
			application.NewService(componentService),
			application.NewService(userService),
		},
	}
}

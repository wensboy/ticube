package ui

import (
	"strconv"

	"github.com/wailsapp/wails/v3/pkg/application"
	domainContext "github.com/wensboy/ticube/backend/domain/context"
	domainRuntime "github.com/wensboy/ticube/backend/domain/runtime"
	domainService "github.com/wensboy/ticube/backend/domain/service"
	"github.com/wensboy/ticube/backend/internal/cast"
	serviceQuestionBankImpl "github.com/wensboy/ticube/backend/service/biz/questionbank"
	serviceQuestionTypeImpl "github.com/wensboy/ticube/backend/service/biz/questiontype"
	serviceUserImpl "github.com/wensboy/ticube/backend/service/biz/user"
	serviceComponentImpl "github.com/wensboy/ticube/backend/service/component"
	serviceHelpImpl "github.com/wensboy/ticube/backend/service/help"
	serviceLogImpl "github.com/wensboy/ticube/backend/service/log"
	serviceMockImpl "github.com/wensboy/ticube/backend/service/mock"
	serviceNoticeImpl "github.com/wensboy/ticube/backend/service/notice"
	servicePerformanceImpl "github.com/wensboy/ticube/backend/service/performance"
	serviceSessionImpl "github.com/wensboy/ticube/backend/service/session"
	serviceSettingImpl "github.com/wensboy/ticube/backend/service/setting"
)

// mockEnabled reports whether the mock service should be registered.
//
// The switch is read from config so the bundled .env file and the process environment reach it through the same
// lookup: mock.enable maps to TICUBE_MOCK_ENABLE under the environment source. A missing or malformed value leaves the
// mock off, because registering a stand-in by accident would hide the real service behind it.
func mockEnabled(cfg domainContext.ConfigContext) bool {
	if cfg == nil {
		return false
	}
	value, found := cfg.Lookup("mock.enable")
	if !found {
		return false
	}
	if enabled, ok := cast.As[bool](value); ok {
		return enabled
	}
	text, ok := cast.As[string](value)
	if !ok {
		return false
	}
	enabled, err := strconv.ParseBool(text)
	return err == nil && enabled
}

// RegisterService builds the services the UI talks to and exposes them to the front end.
func RegisterService(cfg domainContext.ConfigContext, sr *domainRuntime.ServiceRuntime) application.Options {
	// lightpc internal services
	settingService := serviceSettingImpl.NewSettingService()
	helpService := serviceHelpImpl.NewHelpService()
	sessionService := serviceSessionImpl.NewSessionService()
	logService := serviceLogImpl.NewLogService()
	noticeService := serviceNoticeImpl.NewNoticeService()
	performanceService := servicePerformanceImpl.NewPerformanceService()
	// componentService answers what the window cannot: the native interactions of the web view.
	componentService := serviceComponentImpl.NewComponentService()
	services := []domainService.Service{
		settingService,
		helpService,
		sessionService,
		logService,
		noticeService,
		performanceService,
		componentService,
	}
	appServices := []application.Service{
		application.NewService(settingService),
		application.NewService(helpService),
		application.NewService(sessionService),
		application.NewService(logService),
		application.NewService(noticeService),
		application.NewService(performanceService),
		application.NewService(componentService),
	}
	// mockService answers what the window cannot: reading a question bank from disk. It stands in for a backing
	// service that is not wired yet, so the switch in config decides whether it is offered at all.
	if mockEnabled(cfg) {
		mockService := serviceMockImpl.NewMockService()
		services = append(services, mockService)
		appServices = append(appServices, application.NewService(mockService))
	}
	// ticube biz services: 所有 ticube 相关的 biz 服务在下面创建
	userService := serviceUserImpl.NewUserService()
	questionBankService := serviceQuestionBankImpl.NewQuestionBankService()
	questionTypeService := serviceQuestionTypeImpl.NewQuestionTypeService()
	services = append(services, questionBankService, questionTypeService, userService)
	appServices = append(appServices,
		application.NewService(questionBankService),
		application.NewService(questionTypeService),
		application.NewService(userService),
	)
	sr.Register(services...)
	return application.Options{
		Services: appServices,
	}
}

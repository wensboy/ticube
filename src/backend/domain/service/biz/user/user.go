package serviceUser

import (
	serviceSession "github.com/wensboy/lightpc/backend/domain/service/session"
)

// UserClient is the surface the account dialog depends on.
//
// Every call acts on the pair the front end kept after signing in. The pair is an identifier rather than a
// credential: the session service owns the question of whether the window is still open, and this service only
// answers what the account rows say.
type UserClient interface {
	// Profile returns the identity columns of the account together with its detail profile.
	Profile(auth serviceSession.AuthMetaDto) (UserProfileDto, error)
	// SaveProfile writes the editable columns and returns the stored values.
	SaveProfile(auth serviceSession.AuthMetaDto, input UserProfileInputDto) (UserProfileDto, error)
	// ChangePassword replaces the password after checking the current one.
	ChangePassword(auth serviceSession.AuthMetaDto, input UserPasswordInputDto) error
	// SessionRecords returns the newest entries of the session history, newest first.
	SessionRecords(auth serviceSession.AuthMetaDto, input UserSessionRecordsInputDto) ([]UserSessionRecordDto, error)
	// OnlineAnalysis returns the sign ins of one year, grouped by day and counted as a total.
	OnlineAnalysis(auth serviceSession.AuthMetaDto, input UserOnlineAnalysisInputDto) (UserOnlineAnalysisDto, error)
}

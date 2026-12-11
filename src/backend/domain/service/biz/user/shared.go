package serviceUser

import (
	interError "github.com/wensboy/lightpc/backend/internal/error"
)

// Error keys published by the user service.
const (
	// ErrKeyDatabaseMissing reports that the account tables are not reachable.
	ErrKeyDatabaseMissing = "error::service.user::database_missing"
	// ErrKeyNotAuthenticated reports a call whose pair matches no live account.
	ErrKeyNotAuthenticated = "error::service.user::not_authenticated"
	// ErrKeyProfileMissing reports that the account has no detail profile row.
	ErrKeyProfileMissing = "error::service.user::profile_missing"
	// ErrKeyPasswordMismatch reports that the current password does not match the stored hash.
	ErrKeyPasswordMismatch = "error::service.user::password_mismatch"
	// ErrKeyInvalidInput reports a value the account tables would refuse.
	ErrKeyInvalidInput = "error::service.user::invalid_input"
)

// Errors lists every error this service publishes.
//
// The list lives with the contract rather than with the implementation: a caller that compares against a key
// should not have to import the implementation to spell it.
var Errors = []interError.Option{
	{Key: ErrKeyDatabaseMissing, Code: interError.ErrCodeNotExist, Msg: "user: database unavailable"},
	{Key: ErrKeyNotAuthenticated, Code: interError.ErrCodeNotExist, Msg: "user: account not found"},
	{Key: ErrKeyProfileMissing, Code: interError.ErrCodeNotExist, Msg: "user: profile not found"},
	{Key: ErrKeyPasswordMismatch, Code: interError.ErrCodeInvalidParam, Msg: "user: current password is wrong"},
	{Key: ErrKeyInvalidInput, Code: interError.ErrCodeInvalidParam, Msg: "user: invalid input"},
}

// UserProfileDto is what the two profile cards of the dialog render together.
//
// Account stays read only on the interface: it is the second half of the stored pair, so renaming it would leave
// the pair pointing at no row. The detail columns fall back to the empty string, which is the default of the table.
type UserProfileDto struct {
	UID       string `json:"uid"`
	Uname     string `json:"uname"`
	Account   string `json:"account"`
	Nickname  string `json:"nickname"`
	Phone     string `json:"phone"`
	Email     string `json:"email"`
	Avatar    string `json:"avatar"`
	Gender    string `json:"gender"`
	Signature string `json:"signature"`
}

// UserProfileInputDto carries the columns one save may rewrite.
//
// Avatar is stored as given: a URL, a local relative path or the data URL the picker produced. The column holds
// text, so the service has no reason to prefer one form over another.
type UserProfileInputDto struct {
	Uname     string `json:"uname"`
	Nickname  string `json:"nickname"`
	Phone     string `json:"phone"`
	Email     string `json:"email"`
	Avatar    string `json:"avatar"`
	Gender    string `json:"gender"`
	Signature string `json:"signature"`
}

// UserPasswordInputDto carries the current password and its replacement.
type UserPasswordInputDto struct {
	OldPassword string `json:"oldPassword"`
	NewPassword string `json:"newPassword"`
}

// UserSessionRecordDto is one entry of the session history.
//
// ID is the position of the entry in this account's own history, one for the oldest row. The table's auto increment
// is shared by every account, so it would start at whatever number the previous account left behind; the sequence
// answers "which entry is this of mine" instead.
//
// Time is already the display form: the backend formats the instant so the renderer never has to.
type UserSessionRecordDto struct {
	ID     int64  `json:"id"`
	Action string `json:"action"`
	Time   string `json:"time"`
}

// UserSessionRecordsInputDto asks for the newest entries of the history.
//
// Limit is how many rows to return. Zero falls back to the service default and an oversized request is capped
// there too, so a caller cannot pull the whole table through the bridge.
type UserSessionRecordsInputDto struct {
	Limit int `json:"limit"`
}

// UserOnlineDayDto is one cell of the online heatmap.
//
// Count is the number of sign ins recorded on that day: the heatmap and the history read the same table, so a
// filled cell always has a row behind it.
type UserOnlineDayDto struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
}

// UserOnlineAnalysisDto is the answer of one year of sign in activity.
//
// Total is how many times the account signed in during that year. It travels with the days because the footer shows
// it, and the service already holds the rows it groups by day.
type UserOnlineAnalysisDto struct {
	Total int64              `json:"total"`
	Days  []UserOnlineDayDto `json:"days"`
}

// UserOnlineAnalysisInputDto selects the year the heatmap draws.
//
// Year is a calendar year in local time. Zero asks for the current one.
type UserOnlineAnalysisInputDto struct {
	Year int `json:"year"`
}

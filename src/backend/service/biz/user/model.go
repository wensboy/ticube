package serviceUserImpl

import (
	"database/sql"
	"time"

	serviceSession "github.com/wensboy/lightpc/backend/domain/service/session"
)

// UserDao maps a row of users.
//
// Every column of a row is present, including the ones the current flow does not read: the struct is the single
// description of the table, so a column added by a migration has exactly one place to land.
type UserDao struct {
	ID        int64         `json:"id" db:"id"`
	UID       string        `json:"uid" db:"uid"`
	Uname     string        `json:"uname" db:"uname"`
	Account   string        `json:"account" db:"account"`
	Password  string        `json:"-" db:"password"`
	CreatedAt int64         `json:"createdAt" db:"created_at"`
	UpdatedAt int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// UserProfileDao maps a row of user_profiles. UID is a logical reference to users.uid; there is no foreign key.
type UserProfileDao struct {
	ID        int64         `json:"id" db:"id"`
	UID       string        `json:"uid" db:"uid"`
	Email     string        `json:"email" db:"email"`
	Phone     string        `json:"phone" db:"phone"`
	Avatar    string        `json:"avatar" db:"avatar"`
	Nickname  string        `json:"nickname" db:"nickname"`
	Gender    string        `json:"gender" db:"gender"`
	Signature string        `json:"signature" db:"signature"`
	CreatedAt int64         `json:"createdAt" db:"created_at"`
	UpdatedAt int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// UserSessionDao maps a row of user_sessions.
//
// Only the columns the history and the heatmap read are scanned, but the struct still names every column so it
// stays the one description of the table.
type UserSessionDao struct {
	ID         int64          `json:"id" db:"id"`
	UID        string         `json:"uid" db:"uid"`
	Account    string         `json:"account" db:"account"`
	Action     sql.NullString `json:"action" db:"action"`
	Expiration int64          `json:"expiration" db:"expiration"`
	CreatedAt  int64          `json:"createdAt" db:"created_at"`
}

// pairOf names the pair in a log line. It is the same string the front end stores, so both sides can be matched
// while reading a log.
func pairOf(auth serviceSession.AuthMetaDto) string {
	return auth.UID + ":" + auth.Account
}

// instantOf turns a stored unix second into the local clock the interface shows.
func instantOf(second int64) time.Time {
	return time.Unix(second, 0).In(time.Local)
}

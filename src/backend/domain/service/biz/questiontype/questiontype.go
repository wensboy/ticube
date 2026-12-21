package serviceQuestionType

// Client is the surface the question type service offers.
//
// Question types are the rows the dashboard switcher manages and the keys a question bank source qtype maps onto.
// Built-in types come from configuration and are mapped into the list when the user setting enables them; user rows
// live in question_types.
type Client interface {
	// ListQuestionTypes answers one user's aggregated question type list: user rows and configured internal types in
	// one DTO together with the setting that controls whether internal entries are shown.
	ListQuestionTypes(query QuestionTypeListQueryDto) (QuestionTypeListDto, error)
	// CreateQuestionType stores one new type for the user.
	CreateQuestionType(input QuestionTypeInputDto) (QuestionTypeDto, error)
	// UpdateQuestionType rewrites one user row, allowing its key to change too.
	UpdateQuestionType(input QuestionTypeUpdateInputDto) (QuestionTypeDto, error)
	// DeleteQuestionType soft deletes one user row; a missing key is not an error.
	DeleteQuestionType(query QuestionTypeQueryDto) error
}

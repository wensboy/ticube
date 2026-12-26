package serviceQuestionBank

// Analysis groups use a domain-style identifier: <name>.<category>.analysis. Every consumer reads only the group it
// is responsible for, and each group has its own strongly typed record in the service implementation.
const (
	AnalysisGroupSync                   = "sync.sync_and_verification.analysis"
	AnalysisGroupVerification           = "verification.sync_and_verification.analysis"
	AnalysisGroupPracticeLastWeek       = "practice_last_week.analysis"
	AnalysisGroupPracticeLastYear       = "practice_last_year.analysis"
	AnalysisGroupPractisedSources       = "practised_sources.source_courage.analysis"
	AnalysisGroupPractisedVsUnpractised = "practised_vs_unpractised.source_courage.analysis"
	AnalysisGroupPassedPerSource        = "passed_per_source.pass_rate.analysis"
	AnalysisGroupAveragePassRate        = "average_pass_rate.pass_rate.analysis"
	AnalysisGroupPassRatePerSource      = "pass_rate_per_source.pass_rate.analysis"
)

// AnalysisClient is the question analysis surface embedded in the question bank service.
//
// Record methods persist one compact JSON record for their group; retrieve methods return the stored records or
// compute the group from the source/chunk tables when the group has no stored record of its own.
type AnalysisClient interface {
	// RecordSyncState stores one bank sync outcome entry.
	RecordSyncState(input SyncStateDto) error
	// RetrieveSyncState returns fixed length slots of sync states, oldest slot first and today at the right edge.
	RetrieveSyncState(options RetrieveOptionDto) ([]SyncStateDto, error)
	// RecordVerificationState stores one bank verification outcome entry.
	RecordVerificationState(input VerificationStateDto) error
	// RetrieveVerificationState returns fixed length slots of verification states, oldest slot first and today at the right edge.
	RetrieveVerificationState(options RetrieveOptionDto) ([]VerificationStateDto, error)
	// RetrievePracticeLastWeek answers the fixed 7*24 hourly slots derived from passed_per_source records.
	RetrievePracticeLastWeek(options RetrieveOptionDto) ([]PracticeLastWeekDto, error)
	// RetrievePracticeLastYear answers the fixed daily slots of one year derived from passed_per_source records.
	RetrievePracticeLastYear(options RetrieveOptionDto) ([]PracticeLastYearDto, error)
	// RetrievePractisedSources computes the practised chunk count of each source.
	RetrievePractisedSources(options RetrieveOptionDto) ([]PractisedSourceDto, error)
	// RetrievePractisedVsUnpractised computes the practised and unpractised chunk totals of the bank.
	RetrievePractisedVsUnpractised(options RetrieveOptionDto) (PractisedVsUnpractisedDto, error)
	// RecordPassedPerSource stores one per-chunk verification outcome entry.
	RecordPassedPerSource(input PassedPerSourceDto) error
	// RetrievePassedPerSource returns the stored per-chunk verification history in timestamp order.
	RetrievePassedPerSource(options RetrieveOptionDto) ([]PassedPerSourceDto, error)
	// RetrieveAveragePassRate computes the average pass rate across sources that have chunks.
	RetrieveAveragePassRate(options RetrieveOptionDto) (AveragePassRateDto, error)
	// RetrievePassRatePerSource computes the pass rate of each source.
	RetrievePassRatePerSource(options RetrieveOptionDto) ([]PassRatePerSourceDto, error)
}

// RetrieveOptionDto scopes an analysis read to one bank and narrows or shapes its records.
//
// Status groups use now, len and scan to build len slots, each scan seconds wide, ending at now; since is derived as
// now - len*scan. The practice groups use since as the left edge of their fixed slot layout. Raw history reads use
// since, count and limit as filters and caps.
type RetrieveOptionDto struct {
	UID     string `json:"uid"`
	BankKey string `json:"bankKey"`
	Now     int64  `json:"now"`
	Len     int    `json:"len"`
	Scan    int64  `json:"scan"`
	Since   int64  `json:"since"`
	Count   int    `json:"count"`
	Limit   int    `json:"limit"`
}

// SyncStateDto is one sync outcome record. UID and BankKey identify the bank and are not written into the record.
type SyncStateDto struct {
	UID       string `json:"uid"`
	BankKey   string `json:"bankKey"`
	State     int    `json:"state"`
	Timestamp int64  `json:"timestamp"`
}

// VerificationStateDto is one verification outcome record.
type VerificationStateDto struct {
	UID       string `json:"uid"`
	BankKey   string `json:"bankKey"`
	State     int    `json:"state"`
	Timestamp int64  `json:"timestamp"`
}

// PracticeLastWeekDto is one hourly slot of the fixed 7*24 grid. Period is the local hour and Timestamp is the slot
// start.
type PracticeLastWeekDto struct {
	UID       string `json:"uid"`
	BankKey   string `json:"bankKey"`
	Count     int    `json:"count"`
	Period    int    `json:"period"`
	Timestamp int64  `json:"timestamp"`
}

// PracticeLastYearDto is one daily slot of the requested year; Timestamp is the day start.
type PracticeLastYearDto struct {
	UID       string `json:"uid"`
	BankKey   string `json:"bankKey"`
	Count     int    `json:"count"`
	Timestamp int64  `json:"timestamp"`
}

// PassedPerSourceDto is one per-chunk verification outcome record.
type PassedPerSourceDto struct {
	UID           string `json:"uid"`
	BankKey       string `json:"bankKey"`
	Qsource       int64  `json:"qsource"`
	Qchunk        int64  `json:"qchunk"`
	VerifiedState int    `json:"verifiedState"`
	Timestamp     int64  `json:"timestamp"`
}

// PractisedSourceDto is one source's practised chunk count.
type PractisedSourceDto struct {
	ID        int64  `json:"id"`
	Key       string `json:"key"`
	Name      string `json:"name"`
	Practised int    `json:"practised"`
	Total     int    `json:"total"`
}

// PractisedVsUnpractisedDto splits the bank's chunks into practised and unpractised totals.
type PractisedVsUnpractisedDto struct {
	Practised   int `json:"practised"`
	Unpractised int `json:"unpractised"`
}

// AveragePassRateDto carries the average pass rate across the bank's sources, in the range 0 to 1.
type AveragePassRateDto struct {
	AveragePassRate float64 `json:"averagePassRate"`
}

// PassRatePerSourceDto carries one source's pass rate: Passed is its successful verification attempts, Total is the
// sum of practiced_count over its live chunks, and PassRate is Passed/Total in the range 0 to 1.
type PassRatePerSourceDto struct {
	ID       int64   `json:"id"`
	Key      string  `json:"key"`
	Name     string  `json:"name"`
	Passed   int     `json:"passed"`
	Total    int     `json:"total"`
	PassRate float64 `json:"passRate"`
}

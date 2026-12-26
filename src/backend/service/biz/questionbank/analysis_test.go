package serviceQuestionBankImpl

import (
	"strings"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
)

// analysisFixture imports the example bank and answers its key so the analysis tests have a real bank, sources and
// chunks to write against.
func analysisFixture(t *testing.T) (*QuestionBankService, *sqlx.DB, string) {
	t.Helper()

	service, db := newServiceWithDB(t, exampleBank(t))
	banks, err := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	if err != nil || len(banks.Banks) == 0 {
		t.Fatalf("list banks: %v %+v", err, banks)
	}
	return service, db, banks.Banks[0].Key
}

// testBankID reads the database id of the imported example bank.
func testBankID(t *testing.T, db *sqlx.DB) int64 {
	t.Helper()
	var id int64
	if err := db.Get(&id, `SELECT id FROM question_banks WHERE uid = ? AND deleted_at IS NULL LIMIT 1`, testUID); err != nil {
		t.Fatalf("read bank id: %v", err)
	}
	return id
}

// testSourceAndChunkIDs reads the source id and its live chunk ids for one named source.
func testSourceAndChunkIDs(t *testing.T, db *sqlx.DB, bankID int64, name string) (int64, []int64) {
	t.Helper()
	var sourceID int64
	if err := db.Get(&sourceID,
		`SELECT id FROM question_sources WHERE question_bank_id = ? AND name = ? AND deleted_at IS NULL`,
		bankID, name); err != nil {
		t.Fatalf("read source %q: %v", name, err)
	}
	ids := make([]int64, 0)
	if err := db.Select(&ids,
		`SELECT id FROM question_chunks WHERE question_source_id = ? AND deleted_at IS NULL ORDER BY id ASC`,
		sourceID); err != nil {
		t.Fatalf("read chunks of %q: %v", name, err)
	}
	if len(ids) == 0 {
		t.Fatalf("source %q has no chunks", name)
	}
	return sourceID, ids
}

// TestSyncAndVerificationAnalysisHistory covers the sync/verification groups: compact JSON schema, retained history
// rows and the fixed length slot retrieval the status control binds to.
func TestSyncAndVerificationAnalysisHistory(t *testing.T) {
	service, db, key := analysisFixture(t)
	bankID := testBankID(t, db)
	base := int64(1700000000)

	for _, entry := range []serviceQuestionBank.SyncStateDto{
		{UID: testUID, BankKey: key, State: serviceQuestionBank.StatusSuccess, Timestamp: base},
		{UID: testUID, BankKey: key, State: serviceQuestionBank.StatusFailed, Timestamp: base + 20},
		{UID: testUID, BankKey: key, State: serviceQuestionBank.StatusPartial, Timestamp: base + 22},
	} {
		if err := service.RecordSyncState(entry); err != nil {
			t.Fatalf("record sync state: %v", err)
		}
	}

	var liveRows, totalRows int
	if err := db.Get(&liveRows, `SELECT COUNT(*) FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ? AND deleted_at IS NULL`,
		bankID, serviceQuestionBank.AnalysisGroupSync); err != nil {
		t.Fatalf("count live sync rows: %v", err)
	}
	if liveRows != 1 {
		t.Errorf("live sync rows = %d, want 1", liveRows)
	}
	if err := db.Get(&totalRows, `SELECT COUNT(*) FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ?`, bankID, serviceQuestionBank.AnalysisGroupSync); err != nil {
		t.Fatalf("count sync rows: %v", err)
	}
	// Three manual records plus the one the fixture import appended.
	if totalRows != 4 {
		t.Errorf("sync history rows = %d, want 4", totalRows)
	}

	var record string
	if err := db.Get(&record, `SELECT record FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ? AND deleted_at IS NULL`,
		bankID, serviceQuestionBank.AnalysisGroupSync); err != nil {
		t.Fatalf("read latest sync record: %v", err)
	}
	if record != `{"state":2,"timestamp":1700000022}` {
		t.Errorf("sync record = %q, want compact state/timestamp payload only", record)
	}

	// Three 10 second slots ending at base+30: the first holds the success record, the middle stays empty (state 0),
	// and the last takes the latest of the two records that land in it.
	slots, err := service.RetrieveSyncState(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Now: base + 30, Len: 3, Scan: 10,
	})
	if err != nil {
		t.Fatalf("retrieve sync slots: %v", err)
	}
	if len(slots) != 3 {
		t.Fatalf("sync slots = %d, want 3", len(slots))
	}
	wantStates := []int{serviceQuestionBank.StatusSuccess, serviceQuestionBank.StatusUnknown, serviceQuestionBank.StatusPartial}
	for index, slot := range slots {
		if slot.State != wantStates[index] {
			t.Errorf("sync slot %d state = %d, want %d", index, slot.State, wantStates[index])
		}
		if slot.Timestamp != base+int64(index)*10 {
			t.Errorf("sync slot %d timestamp = %d, want %d", index, slot.Timestamp, base+int64(index)*10)
		}
		if slot.UID != testUID || slot.BankKey != key {
			t.Errorf("sync slot %d context = %+v", index, slot)
		}
	}

	// Records before the window left edge are dropped instead of landing in the first slot.
	oldSlots, err := service.RetrieveSyncState(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Now: base + 100, Len: 2, Scan: 10,
	})
	if err != nil {
		t.Fatalf("retrieve older sync window: %v", err)
	}
	if len(oldSlots) != 2 || oldSlots[0].State != serviceQuestionBank.StatusUnknown ||
		oldSlots[1].State != serviceQuestionBank.StatusUnknown {
		t.Errorf("pre-window records leaked into slots: %+v", oldSlots)
	}

	if _, err := service.RetrieveSyncState(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Now: base, Len: 0, Scan: 10,
	}); err == nil {
		t.Error("zero slot length answered no error")
	}
	if _, err := service.RetrieveSyncState(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Now: base, Len: 2, Scan: 0,
	}); err == nil {
		t.Error("zero slot scan answered no error")
	}

	if err := service.RecordVerificationState(serviceQuestionBank.VerificationStateDto{
		UID: testUID, BankKey: key, State: serviceQuestionBank.StatusSuccess, Timestamp: base + 180,
	}); err != nil {
		t.Fatalf("record verification state: %v", err)
	}
	if err := service.RecordVerificationState(serviceQuestionBank.VerificationStateDto{
		UID: testUID, BankKey: key, State: serviceQuestionBank.StatusPartial, Timestamp: base + 240,
	}); err != nil {
		t.Fatalf("record second verification state: %v", err)
	}
	var verifyRecord string
	if err := db.Get(&verifyRecord, `SELECT record FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ? AND deleted_at IS NULL`,
		bankID, serviceQuestionBank.AnalysisGroupVerification); err != nil {
		t.Fatalf("read verification record: %v", err)
	}
	if verifyRecord != `{"state":2,"timestamp":1700000240}` {
		t.Errorf("verification record = %q", verifyRecord)
	}
	verified, err := service.RetrieveVerificationState(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Now: base + 300, Len: 2, Scan: 100,
	})
	if err != nil || len(verified) != 2 ||
		verified[0].State != serviceQuestionBank.StatusSuccess || verified[1].State != serviceQuestionBank.StatusPartial {
		t.Errorf("verification slots = %+v, err %v", verified, err)
	}

	if err := service.RecordSyncState(serviceQuestionBank.SyncStateDto{
		UID: testUID, BankKey: key, State: 4, Timestamp: base,
	}); err == nil {
		t.Error("sync state outside 0..3 answered no error")
	}
	if err := service.RecordVerificationState(serviceQuestionBank.VerificationStateDto{
		UID: testUID, BankKey: key, State: -1, Timestamp: base,
	}); err == nil {
		t.Error("verification state outside 0..3 answered no error")
	}
}

// TestPracticeAnalysisHistory covers the two derived practice grids: both read the passed_per_source records and
// answer fixed slot lists whose counts group records by local hour and day.
func TestPracticeAnalysisHistory(t *testing.T) {
	service, db, key := analysisFixture(t)
	bankID := testBankID(t, db)
	_, chunks := testSourceAndChunkIDs(t, db, bankID, "example_qsource_1")
	sourceID, _ := testSourceAndChunkIDs(t, db, bankID, "example_qsource_1")

	now := time.Now().In(time.Local)
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.Local)
	yesterday := today.AddDate(0, 0, -1)
	record := func(timestamp int64, state int) {
		t.Helper()
		if err := service.RecordPassedPerSource(serviceQuestionBank.PassedPerSourceDto{
			UID: testUID, BankKey: key, Qsource: sourceID, Qchunk: chunks[0],
			VerifiedState: state, Timestamp: timestamp,
		}); err != nil {
			t.Fatalf("record passed per source: %v", err)
		}
	}
	weekSince := today.AddDate(0, 0, -6).Unix()
	record(weekSince, serviceQuestionBank.StatusSuccess)
	record(today.Add(14*time.Hour+10*time.Second).Unix(), serviceQuestionBank.StatusSuccess)
	record(today.Add(14*time.Hour+40*time.Second).Unix(), serviceQuestionBank.StatusFailed)
	record(yesterday.Add(9*time.Hour).Unix(), serviceQuestionBank.StatusSuccess)

	// Last week: seven local days ending today, 24 hourly slots each.
	weeks, err := service.RetrievePracticeLastWeek(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Since: weekSince,
	})
	if err != nil {
		t.Fatalf("retrieve last week slots: %v", err)
	}
	if len(weeks) != 7*24 {
		t.Fatalf("last week slots = %d, want 168", len(weeks))
	}
	weekByStamp := make(map[int64]serviceQuestionBank.PracticeLastWeekDto, len(weeks))
	for _, slot := range weeks {
		weekByStamp[slot.Timestamp] = slot
	}
	todayHour := time.Date(today.Year(), today.Month(), today.Day(), 14, 0, 0, 0, time.Local).Unix()
	yesterdayHour := time.Date(yesterday.Year(), yesterday.Month(), yesterday.Day(), 9, 0, 0, 0, time.Local).Unix()
	if slot, ok := weekByStamp[todayHour]; !ok || slot.Count != 2 || slot.Period != 14 {
		t.Errorf("today 14:00 slot = %+v, found %v", slot, ok)
	}
	if slot, ok := weekByStamp[yesterdayHour]; !ok || slot.Count != 1 || slot.Period != 9 {
		t.Errorf("yesterday 09:00 slot = %+v, found %v", slot, ok)
	}
	if weeks[0].Timestamp != weekSince || weeks[0].Count != 1 || weeks[0].Period != 0 {
		t.Errorf("first week slot = %+v, want timestamp %d count 1", weeks[0], weekSince)
	}

	// Last year: every local day of the calendar year, one slot each.
	yearStart := time.Date(today.Year(), time.January, 1, 0, 0, 0, 0, time.Local)
	years, err := service.RetrievePracticeLastYear(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Since: yearStart.Unix(),
	})
	if err != nil {
		t.Fatalf("retrieve last year slots: %v", err)
	}
	yearEnd := time.Date(today.Year()+1, time.January, 1, 0, 0, 0, 0, time.Local)
	wantDays := int(yearEnd.Sub(yearStart) / (24 * time.Hour))
	if len(years) != wantDays {
		t.Fatalf("last year slots = %d, want %d", len(years), wantDays)
	}
	yearByStamp := make(map[int64]int, len(years))
	for _, slot := range years {
		yearByStamp[slot.Timestamp] = slot.Count
	}
	if count := yearByStamp[today.Unix()]; count != 2 {
		t.Errorf("today year slot count = %d, want 2", count)
	}
	if count := yearByStamp[yesterday.Unix()]; count != 1 {
		t.Errorf("yesterday year slot count = %d, want 1", count)
	}
	if count := yearByStamp[time.Unix(weekSince, 0).Unix()]; count != 1 {
		t.Errorf("week start year slot count = %d, want 1", count)
	}

	// The practice grids share the passed_per_source records; they never write their own group rows.
	var derived int
	if err := db.Get(&derived, `SELECT COUNT(*) FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" IN (?, ?)`, bankID,
		serviceQuestionBank.AnalysisGroupPracticeLastWeek,
		serviceQuestionBank.AnalysisGroupPracticeLastYear); err != nil {
		t.Fatalf("count derived group rows: %v", err)
	}
	if derived != 0 {
		t.Errorf("derived practice groups wrote %d rows, want 0", derived)
	}
}

// TestCoverageAndPassRateAnalysis covers the computed groups over question_sources/question_chunks and the
// passed_per_source verification history.
func TestCoverageAndPassRateAnalysis(t *testing.T) {
	service, db, key := analysisFixture(t)
	bankID := testBankID(t, db)
	options := serviceQuestionBank.RetrieveOptionDto{UID: testUID, BankKey: key}

	// Every check below practices its chunk so practiced_count and the passed_per_source records stay aligned:
	// source 1 practices both chunks (three attempts), source 2 both chunks (three attempts), source 3 its first chunk,
	// source 4 its only chunk, and source 5 stays untouched.
	source1, chunks1 := testSourceAndChunkIDs(t, db, bankID, "example_qsource_1")
	source2, chunks2 := testSourceAndChunkIDs(t, db, bankID, "example_qsource_2")
	source3, chunks3 := testSourceAndChunkIDs(t, db, bankID, "example_qsource_3")
	source4, chunks4 := testSourceAndChunkIDs(t, db, bankID, "example_qsource_4")
	_, _ = testSourceAndChunkIDs(t, db, bankID, "example_qsource_5")
	_, _ = source1, chunks1

	sources, err := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("list sources: %v", err)
	}
	chunksByKey := make(map[string][]serviceQuestionBank.ChunkDto, len(sources))
	for _, source := range sources {
		chunks, listErr := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: source.Key})
		if listErr != nil {
			t.Fatalf("list chunks: %v", listErr)
		}
		chunksByKey[source.Key] = chunks
	}
	practice := func(sourceIndex, chunkIndex int) {
		t.Helper()
		source := sources[sourceIndex]
		chunks := chunksByKey[source.Key]
		if chunkIndex >= len(chunks) {
			t.Fatalf("source %q has no chunk %d", source.Key, chunkIndex)
		}
		if _, err := service.PracticeChunk(serviceQuestionBank.ChunkPracticeInputDto{
			UID: testUID, BankKey: key, SourceKey: source.Key, ChunkID: chunks[chunkIndex].ID,
		}); err != nil {
			t.Fatalf("practice: %v", err)
		}
	}
	practice(0, 0)
	practice(0, 0)
	practice(0, 1)
	practice(1, 0)
	practice(1, 0)
	practice(1, 1)
	practice(2, 0)
	practice(3, 0)

	practisedSources, err := service.RetrievePractisedSources(options)
	if err != nil {
		t.Fatalf("retrieve practised sources: %v", err)
	}
	if len(practisedSources) != 5 {
		t.Fatalf("practised sources = %+v", practisedSources)
	}
	if practisedSources[0].Practised != 2 || practisedSources[0].Total != 2 ||
		practisedSources[1].Practised != 2 || practisedSources[1].Total != 2 ||
		practisedSources[2].Practised != 1 || practisedSources[2].Total != 2 ||
		practisedSources[3].Practised != 1 || practisedSources[3].Total != 1 ||
		practisedSources[4].Practised != 0 || practisedSources[4].Total != 1 {
		t.Errorf("practised source stats = %+v", practisedSources)
	}
	if practisedSources[0].Name != "example_qsource_1" || practisedSources[0].Key != "example-qsource-1" {
		t.Errorf("practised source identity = %+v", practisedSources[0])
	}

	// The list endpoints carry the database ids the analysis record methods need.
	listedSources, err := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil || len(listedSources) == 0 || listedSources[0].Qsource <= 0 {
		t.Fatalf("list sources with qsource id: %v %+v", err, listedSources)
	}
	listedChunks, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: listedSources[0].Key})
	if err != nil || len(listedChunks) == 0 || listedChunks[0].Qchunk <= 0 {
		t.Fatalf("list chunks with qchunk id: %v %+v", err, listedChunks)
	}

	split, err := service.RetrievePractisedVsUnpractised(options)
	if err != nil {
		t.Fatalf("retrieve practised vs unpractised: %v", err)
	}
	if split.Practised != 6 || split.Unpractised != 2 {
		t.Errorf("practised vs unpractised = %+v, want 6/2", split)
	}

	base := int64(1700002000)
	recordPassed := func(source, chunk int64, state int, timestamp int64) {
		t.Helper()
		if err := service.RecordPassedPerSource(serviceQuestionBank.PassedPerSourceDto{
			UID: testUID, BankKey: key, Qsource: source, Qchunk: chunk,
			VerifiedState: state, Timestamp: timestamp,
		}); err != nil {
			t.Fatalf("record passed per source: %v", err)
		}
	}
	recordPassed(source1, chunks1[0], serviceQuestionBank.StatusSuccess, base)
	recordPassed(source1, chunks1[0], serviceQuestionBank.StatusFailed, base+60)
	recordPassed(source1, chunks1[1], serviceQuestionBank.StatusFailed, base)
	recordPassed(source2, chunks2[0], serviceQuestionBank.StatusSuccess, base)
	recordPassed(source2, chunks2[0], serviceQuestionBank.StatusSuccess, base+30)
	recordPassed(source2, chunks2[1], serviceQuestionBank.StatusSuccess, base)
	recordPassed(source3, chunks3[0], serviceQuestionBank.StatusPartial, base)
	recordPassed(source4, chunks4[0], serviceQuestionBank.StatusSuccess, base)

	var passedRecord string
	if err := db.Get(&passedRecord, `SELECT record FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ? AND deleted_at IS NULL`,
		bankID, serviceQuestionBank.AnalysisGroupPassedPerSource); err != nil {
		t.Fatalf("read passed record: %v", err)
	}
	if !strings.HasPrefix(passedRecord, `{"qsource":`) || !strings.Contains(passedRecord, `"verifiedState":3`) {
		t.Errorf("passed record = %q", passedRecord)
	}

	history, err := service.RetrievePassedPerSource(options)
	if err != nil {
		t.Fatalf("retrieve passed per source: %v", err)
	}
	if len(history) != 8 {
		t.Errorf("passed history = %d rows, want 8", len(history))
	}
	filtered, err := service.RetrievePassedPerSource(serviceQuestionBank.RetrieveOptionDto{
		UID: testUID, BankKey: key, Since: base + 30,
	})
	if err != nil || len(filtered) != 2 {
		t.Errorf("passed history since = %+v, err %v", filtered, err)
	}

	// Passed counts the successful verification records and Total sums practiced_count over the source's live chunks:
	// source1 has one success out of three practiced attempts, source2 three successes out of three attempts, source3
	// none out of one attempt (partial is not success), source4 one out of one, and source5 has no practice attempts.
	perSource, err := service.RetrievePassRatePerSource(options)
	if err != nil {
		t.Fatalf("retrieve pass rate per source: %v", err)
	}
	wantPassed := []int{1, 3, 0, 1, 0}
	wantTotal := []int{3, 3, 1, 1, 0}
	if len(perSource) != len(wantPassed) {
		t.Fatalf("pass rate per source = %+v", perSource)
	}
	for index, entry := range perSource {
		if entry.Passed != wantPassed[index] || entry.Total != wantTotal[index] {
			t.Errorf("source %d pass counts = %d/%d, want %d/%d",
				index, entry.Passed, entry.Total, wantPassed[index], wantTotal[index])
		}
		expectedRate := 0.0
		if wantTotal[index] > 0 {
			expectedRate = float64(wantPassed[index]) / float64(wantTotal[index])
		}
		if entry.PassRate < expectedRate-0.0001 || entry.PassRate > expectedRate+0.0001 {
			t.Errorf("source %d rate = %v, want %v", index, entry.PassRate, expectedRate)
		}
	}

	average, err := service.RetrieveAveragePassRate(options)
	if err != nil {
		t.Fatalf("retrieve average pass rate: %v", err)
	}
	// The average only counts sources that have a passed_per_source record (source 5 has none).
	wantAverage := (1.0/3.0 + 1.0 + 0.0 + 1.0) / 4.0
	if average.AveragePassRate < wantAverage-0.0001 || average.AveragePassRate > wantAverage+0.0001 {
		t.Errorf("average pass rate = %v, want %v", average.AveragePassRate, wantAverage)
	}

	if err := service.RecordPassedPerSource(serviceQuestionBank.PassedPerSourceDto{
		UID: testUID, BankKey: key, Qsource: source1, Qchunk: 999999,
		VerifiedState: serviceQuestionBank.StatusSuccess, Timestamp: base,
	}); err == nil {
		t.Error("passed record with an unknown chunk answered no error")
	}
	if err := service.RecordPassedPerSource(serviceQuestionBank.PassedPerSourceDto{
		UID: testUID, BankKey: key, Qsource: source1, Qchunk: chunks2[0],
		VerifiedState: serviceQuestionBank.StatusSuccess, Timestamp: base,
	}); err == nil {
		t.Error("passed record with a chunk from another source answered no error")
	}
}

package serviceQuestionBankImpl

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"sort"
	"time"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// Record payloads mirror the exact compact JSON schema documented in docs/biz/01-questionBank.md. The transport DTOs
// carry uid and bankKey beside these fields, but those context fields never enter the persisted record.

type syncStateRecord struct {
	State     int   `json:"state"`
	Timestamp int64 `json:"timestamp"`
}

type verificationStateRecord struct {
	State     int   `json:"state"`
	Timestamp int64 `json:"timestamp"`
}

type passedPerSourceRecord struct {
	Qsource       int64 `json:"qsource"`
	Qchunk        int64 `json:"qchunk"`
	VerifiedState int   `json:"verifiedState"`
	Timestamp     int64 `json:"timestamp"`
}

// validAnalysisStatus reports whether a documented status lies on the shared 0..3 scale.
func validAnalysisStatus(value int) bool {
	return value >= serviceQuestionBank.StatusUnknown && value <= serviceQuestionBank.StatusSuccess
}

// analysisTimestamp stamps a missing timestamp with the current moment and keeps caller supplied unix seconds.
func analysisTimestamp(value int64) int64 {
	if value <= 0 {
		return time.Now().Unix()
	}
	return value
}

// invalidAnalysis builds the error returned when a record or retrieval option falls outside its documented domain.
func invalidAnalysis(format string, args ...any) error {
	return interError.Retrieve(serviceQuestionBank.ErrKeyAnalysisInvalid).Wrap(fmt.Errorf(format, args...))
}

// saveAnalysisGroupByID appends one compact JSON record to a group by bank id. The stored created_at never falls
// behind the record timestamp, keeping the since query a safe left boundary.
func (s *QuestionBankService) saveAnalysisGroupByID(bankID int64, group string, payload any, timestamp int64) error {
	if s.db == nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing)
	}
	at := time.Now().Unix()
	if timestamp >= at {
		// Keep created_at strictly after the record timestamp so a since query built from it is a safe left edge.
		at = timestamp + 1
	}
	if err := appendAnalysisDao(context.Background(), s.db, bankID, group, payload, at); err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	return nil
}

// saveAnalysisGroup appends one compact JSON record to a group of a known bank.
func (s *QuestionBankService) saveAnalysisGroup(bank *bankRecord, group string, payload any, timestamp int64) error {
	return s.saveAnalysisGroupByID(bank.id, group, payload, timestamp)
}

// recordSyncStateForBank appends one sync state record from an internal backend action.
func (s *QuestionBankService) recordSyncStateForBank(bankID int64, state int, timestamp int64) error {
	if !validAnalysisStatus(state) {
		return invalidAnalysis("sync state %d is outside 0..3", state)
	}
	value := analysisTimestamp(timestamp)
	return s.saveAnalysisGroupByID(bankID, serviceQuestionBank.AnalysisGroupSync, syncStateRecord{
		State:     state,
		Timestamp: value,
	}, value)
}

// recordVerificationStateForBank appends one verification state record from an internal backend action.
func (s *QuestionBankService) recordVerificationStateForBank(bankID int64, state int, timestamp int64) error {
	if !validAnalysisStatus(state) {
		return invalidAnalysis("verification state %d is outside 0..3", state)
	}
	value := analysisTimestamp(timestamp)
	return s.saveAnalysisGroupByID(bankID, serviceQuestionBank.AnalysisGroupVerification, verificationStateRecord{
		State:     state,
		Timestamp: value,
	}, value)
}

// recordSyncAnalysis appends a sync analysis record for a backend action; a failure is logged instead of hiding the
// action that already succeeded.
func (s *QuestionBankService) recordSyncAnalysis(bankID int64, state int, timestamp int64) {
	if err := s.recordSyncStateForBank(bankID, state, timestamp); err != nil {
		slog.Default().Warn("analysis sync record failed", "group", "questionbank", "bank", bankID, "err", err)
	}
}

// recordVerificationAnalysis appends a verification analysis record for a backend action.
func (s *QuestionBankService) recordVerificationAnalysis(bankID int64, state int, timestamp int64) {
	if err := s.recordVerificationStateForBank(bankID, state, timestamp); err != nil {
		slog.Default().Warn("analysis verification record failed", "group", "questionbank", "bank", bankID, "err", err)
	}
}

// readAnalysisHistory decodes one group's rows and applies the raw history filters (since by parsed record
// timestamp, then count/limit keeping the newest matching records).
func readAnalysisHistory[T any](
	s *QuestionBankService,
	bank *bankRecord,
	options serviceQuestionBank.RetrieveOptionDto,
	group string,
	decode func([]byte) (T, int64, error),
) ([]T, error) {
	rows, err := listAnalysisDaos(context.Background(), s.db, bank.id, group)
	if err != nil {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}

	type entry struct {
		id        int64
		timestamp int64
		value     T
	}
	entries := make([]entry, 0, len(rows))
	for _, row := range rows {
		value, timestamp, decodeErr := decode(row.Record)
		if decodeErr != nil {
			return nil, interError.Retrieve(serviceQuestionBank.ErrKeyAnalysisInvalid).
				Wrap(fmt.Errorf("decode group %q record %d: %w", group, row.ID, decodeErr))
		}
		if options.Since > 0 && timestamp < options.Since {
			continue
		}
		entries = append(entries, entry{id: row.ID, timestamp: timestamp, value: value})
	}
	sort.SliceStable(entries, func(left, right int) bool {
		if entries[left].timestamp == entries[right].timestamp {
			return entries[left].id < entries[right].id
		}
		return entries[left].timestamp < entries[right].timestamp
	})

	limit := 0
	if options.Count > 0 {
		limit = options.Count
	}
	if options.Limit > 0 && (limit == 0 || options.Limit < limit) {
		limit = options.Limit
	}
	if limit > 0 && len(entries) > limit {
		entries = entries[len(entries)-limit:]
	}

	result := make([]T, 0, len(entries))
	for _, item := range entries {
		result = append(result, item.value)
	}
	return result, nil
}

// decodeStateRecord reads one stored state/time pair shared by the sync and verification groups.
func decodeStateRecord(record []byte) (int, int64, error) {
	var payload struct {
		State     int   `json:"state"`
		Timestamp int64 `json:"timestamp"`
	}
	if err := json.Unmarshal(record, &payload); err != nil {
		return 0, 0, err
	}
	return payload.State, payload.Timestamp, nil
}

// decodePassedPerSourceRecord reads one stored per-chunk verification payload.
func decodePassedPerSourceRecord(record []byte) (passedPerSourceRecord, int64, error) {
	var payload passedPerSourceRecord
	if err := json.Unmarshal(record, &payload); err != nil {
		return payload, 0, err
	}
	return payload, payload.Timestamp, nil
}

// slotWindow resolves the fixed length slot window a status read asks for.
func slotWindow(options serviceQuestionBank.RetrieveOptionDto) (now int64, since int64, err error) {
	if options.Len <= 0 {
		return 0, 0, invalidAnalysis("slot length %d must be positive", options.Len)
	}
	if options.Scan <= 0 {
		return 0, 0, invalidAnalysis("slot scan %d must be positive", options.Scan)
	}
	now = options.Now
	if now <= 0 {
		now = time.Now().Unix()
	}
	since = now - int64(options.Len)*options.Scan
	return now, since, nil
}

// retrieveStatusSlots maps stored state records onto a fixed length slot list. The rightmost slot ends at now, the
// left edge is since = now - len*scan, empty slots carry state 0, and the latest record (by parsed timestamp, then row
// id) inside one slot wins. Slot timestamps are the slot starts so the caller can label every slot.
func retrieveStatusSlots(
	s *QuestionBankService,
	bank *bankRecord,
	options serviceQuestionBank.RetrieveOptionDto,
	group string,
) ([]statusSlot, error) {
	now, since, err := slotWindow(options)
	if err != nil {
		return nil, err
	}
	rows, err := listAnalysisDaosSince(context.Background(), s.db, bank.id, group, since)
	if err != nil {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}

	slots := make([]statusSlot, options.Len)
	for index := range slots {
		slots[index].timestamp = since + int64(index)*options.Scan
	}
	for _, row := range rows {
		state, timestamp, decodeErr := decodeStateRecord(row.Record)
		if decodeErr != nil {
			return nil, interError.Retrieve(serviceQuestionBank.ErrKeyAnalysisInvalid).
				Wrap(fmt.Errorf("decode group %q record %d: %w", group, row.ID, decodeErr))
		}
		if timestamp < since || timestamp > now {
			continue
		}
		index := int((timestamp - since) / options.Scan)
		if index >= len(slots) {
			index = len(slots) - 1
		}
		if index < 0 {
			continue
		}
		current := &slots[index]
		if !current.hasRecord || timestamp > current.recordTimestamp ||
			(timestamp == current.recordTimestamp && row.ID > current.rowID) {
			current.hasRecord = true
			current.state = state
			current.recordTimestamp = timestamp
			current.rowID = row.ID
		}
	}
	return slots, nil
}

// statusSlot is one aggregated status slot of a fixed length analysis control.
type statusSlot struct {
	state           int
	hasRecord       bool
	timestamp       int64
	recordTimestamp int64
	rowID           int64
}

// RecordSyncState implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RecordSyncState(input serviceQuestionBank.SyncStateDto) error {
	bank, err := s.record(input.UID, input.BankKey)
	if err != nil {
		return err
	}
	if !validAnalysisStatus(input.State) {
		return invalidAnalysis("sync state %d is outside 0..3", input.State)
	}
	return s.recordSyncStateForBank(bank.id, input.State, input.Timestamp)
}

// RetrieveSyncState implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RetrieveSyncState(options serviceQuestionBank.RetrieveOptionDto) ([]serviceQuestionBank.SyncStateDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return nil, err
	}
	slots, err := retrieveStatusSlots(s, bank, options, serviceQuestionBank.AnalysisGroupSync)
	if err != nil {
		return nil, err
	}
	result := make([]serviceQuestionBank.SyncStateDto, 0, len(slots))
	for _, slot := range slots {
		result = append(result, serviceQuestionBank.SyncStateDto{
			UID:       options.UID,
			BankKey:   options.BankKey,
			State:     slot.state,
			Timestamp: slot.timestamp,
		})
	}
	return result, nil
}

// RecordVerificationState implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RecordVerificationState(input serviceQuestionBank.VerificationStateDto) error {
	bank, err := s.record(input.UID, input.BankKey)
	if err != nil {
		return err
	}
	if !validAnalysisStatus(input.State) {
		return invalidAnalysis("verification state %d is outside 0..3", input.State)
	}
	return s.recordVerificationStateForBank(bank.id, input.State, input.Timestamp)
}

// RetrieveVerificationState implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RetrieveVerificationState(options serviceQuestionBank.RetrieveOptionDto) ([]serviceQuestionBank.VerificationStateDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return nil, err
	}
	slots, err := retrieveStatusSlots(s, bank, options, serviceQuestionBank.AnalysisGroupVerification)
	if err != nil {
		return nil, err
	}
	result := make([]serviceQuestionBank.VerificationStateDto, 0, len(slots))
	for _, slot := range slots {
		result = append(result, serviceQuestionBank.VerificationStateDto{
			UID:       options.UID,
			BankKey:   options.BankKey,
			State:     slot.state,
			Timestamp: slot.timestamp,
		})
	}
	return result, nil
}

// localDateKey formats the local calendar date of a time.
func localDateKey(value time.Time) string {
	return value.Format("2006-01-02")
}

// passedRecordsInRange reads the passed_per_source records whose parsed timestamp lies in [start, end).
func (s *QuestionBankService) passedRecordsInRange(bank *bankRecord, start, end int64) ([]passedPerSourceRecord, error) {
	rows, err := listAnalysisDaosSince(context.Background(), s.db, bank.id, serviceQuestionBank.AnalysisGroupPassedPerSource, start)
	if err != nil {
		return nil, err
	}
	result := make([]passedPerSourceRecord, 0, len(rows))
	for _, row := range rows {
		payload, timestamp, decodeErr := decodePassedPerSourceRecord(row.Record)
		if decodeErr != nil {
			return nil, fmt.Errorf("decode group %q record %d: %w",
				serviceQuestionBank.AnalysisGroupPassedPerSource, row.ID, decodeErr)
		}
		if timestamp < start || timestamp >= end {
			continue
		}
		result = append(result, payload)
	}
	return result, nil
}

// retrievePracticeSlotsAnchor resolves the local anchor timestamp for the practice grids.
func retrievePracticeSlotsAnchor(options serviceQuestionBank.RetrieveOptionDto) int64 {
	if options.Since > 0 {
		return options.Since
	}
	if options.Now > 0 {
		return options.Now
	}
	return time.Now().Unix()
}

// RetrievePracticeLastWeek implements serviceQuestionBank.AnalysisClient: it derives the fixed 7*24 hourly grid
// from the passed_per_source records in the week starting at the local date containing options.since.
func (s *QuestionBankService) RetrievePracticeLastWeek(options serviceQuestionBank.RetrieveOptionDto) ([]serviceQuestionBank.PracticeLastWeekDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return nil, err
	}
	anchor := time.Unix(retrievePracticeSlotsAnchor(options), 0).In(time.Local)
	start := time.Date(anchor.Year(), anchor.Month(), anchor.Day(), 0, 0, 0, 0, time.Local)
	end := start.AddDate(0, 0, 7)

	slots := make([]serviceQuestionBank.PracticeLastWeekDto, 0, 7*24)
	daySlotStart := make(map[string]int, 7)
	for day := 0; day < 7; day++ {
		dayStart := start.AddDate(0, 0, day)
		daySlotStart[localDateKey(dayStart)] = len(slots)
		for hour := 0; hour < 24; hour++ {
			hourStart := time.Date(dayStart.Year(), dayStart.Month(), dayStart.Day(), hour, 0, 0, 0, time.Local)
			slots = append(slots, serviceQuestionBank.PracticeLastWeekDto{
				UID:       options.UID,
				BankKey:   options.BankKey,
				Count:     0,
				Period:    hour,
				Timestamp: hourStart.Unix(),
			})
		}
	}

	records, err := s.passedRecordsInRange(bank, start.Unix(), end.Unix())
	if err != nil {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	for _, record := range records {
		local := time.Unix(record.Timestamp, 0).In(time.Local)
		offset, found := daySlotStart[localDateKey(local)]
		if !found {
			continue
		}
		slots[offset+local.Hour()].Count++
	}
	return slots, nil
}

// RetrievePracticeLastYear implements serviceQuestionBank.AnalysisClient: it derives one daily slot per day of the
// calendar year containing options.since from the passed_per_source records of that year.
func (s *QuestionBankService) RetrievePracticeLastYear(options serviceQuestionBank.RetrieveOptionDto) ([]serviceQuestionBank.PracticeLastYearDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return nil, err
	}
	anchor := time.Unix(retrievePracticeSlotsAnchor(options), 0).In(time.Local)
	start := time.Date(anchor.Year(), time.January, 1, 0, 0, 0, 0, time.Local)
	end := time.Date(anchor.Year()+1, time.January, 1, 0, 0, 0, 0, time.Local)

	slots := make([]serviceQuestionBank.PracticeLastYearDto, 0, 366)
	slotIndex := make(map[string]int, 366)
	for day := start; day.Before(end); day = day.AddDate(0, 0, 1) {
		slotIndex[localDateKey(day)] = len(slots)
		slots = append(slots, serviceQuestionBank.PracticeLastYearDto{
			UID:       options.UID,
			BankKey:   options.BankKey,
			Count:     0,
			Timestamp: day.Unix(),
		})
	}

	records, err := s.passedRecordsInRange(bank, start.Unix(), end.Unix())
	if err != nil {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	for _, record := range records {
		local := time.Unix(record.Timestamp, 0).In(time.Local)
		if index, found := slotIndex[localDateKey(local)]; found {
			slots[index].Count++
		}
	}
	return slots, nil
}

// RecordPassedPerSource implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RecordPassedPerSource(input serviceQuestionBank.PassedPerSourceDto) error {
	bank, err := s.record(input.UID, input.BankKey)
	if err != nil {
		return err
	}
	if input.Qsource <= 0 || input.Qchunk <= 0 {
		return invalidAnalysis("qsource %d and qchunk %d must be positive ids", input.Qsource, input.Qchunk)
	}
	if !validAnalysisStatus(input.VerifiedState) {
		return invalidAnalysis("verified state %d is outside 0..3", input.VerifiedState)
	}
	belongs, err := questionSourceBelongsToBank(context.Background(), s.db, bank.id, input.Qsource)
	if err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	if !belongs {
		return interError.Retrieve(serviceQuestionBank.ErrKeySourceNotFound).
			Wrap(fmt.Errorf("question source %d is not part of bank %q", input.Qsource, input.BankKey))
	}
	belongs, err = questionChunkBelongsToSource(context.Background(), s.db, bank.id, input.Qsource, input.Qchunk)
	if err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	if !belongs {
		return interError.Retrieve(serviceQuestionBank.ErrKeyChunkNotFound).
			Wrap(fmt.Errorf("question chunk %d is not part of source %d", input.Qchunk, input.Qsource))
	}
	timestamp := analysisTimestamp(input.Timestamp)
	return s.saveAnalysisGroup(bank, serviceQuestionBank.AnalysisGroupPassedPerSource, passedPerSourceRecord{
		Qsource:       input.Qsource,
		Qchunk:        input.Qchunk,
		VerifiedState: input.VerifiedState,
		Timestamp:     timestamp,
	}, timestamp)
}

// RetrievePassedPerSource implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RetrievePassedPerSource(options serviceQuestionBank.RetrieveOptionDto) ([]serviceQuestionBank.PassedPerSourceDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return nil, err
	}
	values, err := readAnalysisHistory(s, bank, options, serviceQuestionBank.AnalysisGroupPassedPerSource, decodePassedPerSourceRecord)
	if err != nil {
		return nil, err
	}
	result := make([]serviceQuestionBank.PassedPerSourceDto, 0, len(values))
	for _, payload := range values {
		result = append(result, serviceQuestionBank.PassedPerSourceDto{
			UID:           options.UID,
			BankKey:       options.BankKey,
			Qsource:       payload.Qsource,
			Qchunk:        payload.Qchunk,
			VerifiedState: payload.VerifiedState,
			Timestamp:     payload.Timestamp,
		})
	}
	return result, nil
}

// RetrievePractisedSources implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RetrievePractisedSources(options serviceQuestionBank.RetrieveOptionDto) ([]serviceQuestionBank.PractisedSourceDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return nil, err
	}
	stats, err := sourcePracticeStatsDao(context.Background(), s.db, bank.id)
	if err != nil {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	result := make([]serviceQuestionBank.PractisedSourceDto, 0, len(stats))
	for _, stat := range stats {
		result = append(result, serviceQuestionBank.PractisedSourceDto{
			ID:        stat.ID,
			Key:       slug(stat.Name),
			Name:      stat.Name,
			Practised: stat.Practised,
			Total:     stat.Total,
		})
	}
	return result, nil
}

// RetrievePractisedVsUnpractised implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RetrievePractisedVsUnpractised(options serviceQuestionBank.RetrieveOptionDto) (serviceQuestionBank.PractisedVsUnpractisedDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return serviceQuestionBank.PractisedVsUnpractisedDto{}, err
	}
	practised, total, err := practisedChunkTotalsDao(context.Background(), s.db, bank.id)
	if err != nil {
		return serviceQuestionBank.PractisedVsUnpractisedDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	return serviceQuestionBank.PractisedVsUnpractisedDto{
		Practised:   int(practised),
		Unpractised: int(total - practised),
	}, nil
}

// passRateStats computes each source's pass rate from live chunks and the passed_per_source records: Passed counts
// the successful verification records of the source's live chunks and Total is the sum of practiced_count across those
// chunks, so the rate is passed attempts over practiced attempts. The recorded map marks sources that have at least
// one live chunk record, which is what the average counts.
func (s *QuestionBankService) passRateStats(bank *bankRecord) ([]serviceQuestionBank.PassRatePerSourceDto, map[int64]bool, error) {
	ctx := context.Background()
	sources, err := sourcePracticeStatsDao(ctx, s.db, bank.id)
	if err != nil {
		return nil, nil, err
	}
	ownership, err := liveChunkOwnersDao(ctx, s.db, bank.id)
	if err != nil {
		return nil, nil, err
	}
	rows, err := listAnalysisDaos(ctx, s.db, bank.id, serviceQuestionBank.AnalysisGroupPassedPerSource)
	if err != nil {
		return nil, nil, err
	}

	recorded := make(map[int64]bool)
	passedBySource := make(map[int64]int)
	for _, row := range rows {
		payload, _, decodeErr := decodePassedPerSourceRecord(row.Record)
		if decodeErr != nil {
			return nil, nil, fmt.Errorf("decode group %q record %d: %w",
				serviceQuestionBank.AnalysisGroupPassedPerSource, row.ID, decodeErr)
		}
		sourceID, live := ownership[payload.Qchunk]
		if !live || payload.Qsource != sourceID {
			continue
		}
		recorded[sourceID] = true
		if payload.VerifiedState == serviceQuestionBank.StatusSuccess {
			passedBySource[sourceID]++
		}
	}

	result := make([]serviceQuestionBank.PassRatePerSourceDto, 0, len(sources))
	for _, source := range sources {
		passed := passedBySource[source.ID]
		total := source.PracticedTotal
		rate := 0.0
		if total > 0 {
			rate = float64(passed) / float64(total)
		}
		result = append(result, serviceQuestionBank.PassRatePerSourceDto{
			ID:       source.ID,
			Key:      slug(source.Name),
			Name:     source.Name,
			Passed:   passed,
			Total:    total,
			PassRate: rate,
		})
	}
	return result, recorded, nil
}

// RetrievePassRatePerSource implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RetrievePassRatePerSource(options serviceQuestionBank.RetrieveOptionDto) ([]serviceQuestionBank.PassRatePerSourceDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return nil, err
	}
	result, _, err := s.passRateStats(bank)
	if err != nil {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	return result, nil
}

// RetrieveAveragePassRate implements serviceQuestionBank.AnalysisClient.
func (s *QuestionBankService) RetrieveAveragePassRate(options serviceQuestionBank.RetrieveOptionDto) (serviceQuestionBank.AveragePassRateDto, error) {
	bank, err := s.record(options.UID, options.BankKey)
	if err != nil {
		return serviceQuestionBank.AveragePassRateDto{}, err
	}
	rates, recorded, err := s.passRateStats(bank)
	if err != nil {
		return serviceQuestionBank.AveragePassRateDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	sum := 0.0
	count := 0
	for _, source := range rates {
		if !recorded[source.ID] {
			continue
		}
		sum += source.PassRate
		count++
	}
	average := 0.0
	if count > 0 {
		average = sum / float64(count)
	}
	return serviceQuestionBank.AveragePassRateDto{AveragePassRate: average}, nil
}

// sourcePracticeStat is one source row with its live chunk totals used by the computed coverage groups.
type sourcePracticeStat struct {
	ID             int64  `db:"id"`
	Name           string `db:"name"`
	Total          int    `db:"total"`
	Practised      int    `db:"practised"`
	PracticedTotal int    `db:"practiced_total"`
}

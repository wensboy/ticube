package serviceQuestionBank

// Client is the surface the question bank service offers.
//
// A bank is a directory of files, not a row: the service reads the manifest at its root, indexes what it finds, and
// answers questions about the index. Every method below is about that index or about moving a bank in and out of the
// disk - nothing here knows what a question means, which is what keeps the bank pluggable.
type Client interface {
	// ListBanks answers every bank the user owns, in the order they were loaded.
	ListBanks(query BankListQueryDto) (BankListDto, error)
	// BankMeta answers one bank's meta, which is what the manifest declared.
	BankMeta(query BankQueryDto) (BankMetaDto, error)
	// ListSources answers the sources of one bank.
	ListSources(query BankQueryDto) ([]SourceDto, error)
	// ListChunks answers the questions of one source, in manifest order.
	ListChunks(query ChunkQueryDto) ([]ChunkDto, error)
	// ImportBank reads a bank directory, adds it to the owner's index and answers its meta.
	ImportBank(input ImportInputDto) (BankMetaDto, error)
	// ExportBank writes a bank back out in the structure an import reads.
	ExportBank(input ExportInputDto) (ExportResultDto, error)
	// ExportConfig answers the export values the dialog echoes: where an archive lands, the formats the writer offers
	// and the one preselected.
	ExportConfig() (ExportConfigDto, error)
	// ReloadBank re-reads one bank from disk, which is how an edited bank is picked up.
	ReloadBank(query BankQueryDto) (BankMetaDto, error)
	// VerifyBank checks a bank against the rules and answers what it found.
	VerifyBank(query BankQueryDto) (VerifyResultDto, error)
	// SyncBank records a successful sync of one bank and answers its meta.
	SyncBank(query BankQueryDto) (BankMetaDto, error)
	// CollectChunk records whether one question is in the collection.
	CollectChunk(input ChunkMarkInputDto) (ChunkDto, error)
	// MarkChunk records the practice mark of one question.
	MarkChunk(input ChunkMarkInputDto) (ChunkDto, error)
	// PracticeChunk records one practice attempt of one question, stamping the moment and incrementing its count.
	PracticeChunk(input ChunkPracticeInputDto) (ChunkDto, error)
	// BankConfig answers the program side controls of one bank.
	BankConfig(query BankQueryDto) (BankConfigDto, error)
	// UpdateBankConfig writes the program side controls of one bank.
	UpdateBankConfig(input BankConfigInputDto) (BankConfigDto, error)
	// UpdateBankPin pins or unpins one bank.
	UpdateBankPin(input BankPinInputDto) (BankMetaDto, error)
	// DeleteBank removes one bank from the index and records the removal.
	DeleteBank(query BankQueryDto) error
	// AnalysisClient is the question analysis surface, kept as a separate contract embedded in this service.
	AnalysisClient
}

// Serializer parses one fixed question bank structure into a bank object of type T.
type Serializer[T any] interface {
	// Serialize parses source into a bank object. For a directory structure source is the bank root directory.
	Serialize(source string) (T, error)
}

// Deserializer fills one fixed question bank structure back from a bank object of type T.
type Deserializer[T any] interface {
	// Deserialize writes bank back into target. For a directory structure target is the bank root directory.
	Deserialize(bank T, target string) error
}

// Parser pairs the two operations a bank format has to provide.
//
// T is the bank object type that represents the bank content. Import and export only depend on this pair, so changing
// the bank format means swapping the parser rather than rewriting the service.
type Parser[T any] interface {
	Serializer[T]
	Deserializer[T]
}

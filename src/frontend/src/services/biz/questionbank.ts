import { z } from 'zod'
import { QuestionBankService as QuestionBankBinding } from '../../../bindings/github.com/wensboy/ticube/backend/service/biz/questionbank'
import { readAuth } from '@/features/auth/libs/session'

// statusSchema validates the numeric status the backend writes: 0 unknown, 1 failed, 2 partial success, 3 success.
const statusSchema = z.number().int().min(0).max(3).default(0)

const bankMetaSchema = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string().default(''),
  version: z.string().default(''),
  author: z.string().default(''),
  tags: z.array(z.string()).nullable().transform((value) => value ?? []),
  path: z.string().default(''),
  pin: z.boolean().default(false),
  extra: z.record(z.string(), z.unknown()).nullable().transform((value) => value ?? {}),
  sources: z.number().default(0),
  chunks: z.number().default(0),
  syncedAt: z.string().default(''),
  verifyStatus: statusSchema,
  syncStatus: statusSchema,
})

// The backend DTO names the wire field qtype; the interface reads it as questionType, so the schema renames it once
// here and every caller above only sees questionType.
const sourceSchema = z
  .object({
    qsource: z.number().default(0),
    key: z.string(),
    name: z.string(),
    description: z.string().default(''),
    qtype: z.string().default(''),
    count: z.number().default(0),
  })
  .transform(({ qtype, ...rest }) => ({ ...rest, questionType: qtype }))

const chunkSchema = z
  .object({
    id: z.string(),
    qchunk: z.number().default(0),
    qtype: z.string().default(''),
    question: z.string().default(''),
    preceding: z.string().default(''),
    prompt: z.string().default(''),
    following: z.string().default(''),
    answer: z.string().default(''),
    collected: z.boolean().default(false),
    marked: z.boolean().default(false),
    lastPracticed: z.string().default(''),
    practiceCount: z.number().default(0),
  })
  .transform(({ qtype, ...rest }) => ({ ...rest, questionType: qtype }))

const exportFormatSchema = z.object({
  available: z.array(z.string()).nullable().transform((value) => value ?? []),
  default: z.string().default(''),
})

const exportConfigSchema = z.object({
  dir: z.string().default(''),
  format: exportFormatSchema,
})

const exportResultSchema = z.object({
  path: z.string().default(''),
  sources: z.number().default(0),
  chunks: z.number().default(0),
})

const verifyResultSchema = z.object({
  bankKey: z.string().default(''),
  status: statusSchema,
  findings: z
    .array(
      z.object({
        scope: z.string().default(''),
        key: z.string().default(''),
        message: z.string().default(''),
      }),
    )
    .nullable()
    .transform((value) => value ?? []),
})

const syncStateSchema = z.object({
  state: statusSchema,
  timestamp: z.number().int().default(0),
})

const verificationStateSchema = syncStateSchema

const practiceLastWeekSchema = z.object({
  count: z.number().default(0),
  period: z.number().int().default(0),
  timestamp: z.number().int().default(0),
})

const practiceLastYearSchema = z.object({
  count: z.number().default(0),
  timestamp: z.number().int().default(0),
})

const passedPerSourceSchema = z.object({
  qsource: z.number().int().default(0),
  qchunk: z.number().int().default(0),
  verifiedState: statusSchema,
  timestamp: z.number().int().default(0),
})

const practisedSourceSchema = z.object({
  id: z.number().int().default(0),
  key: z.string().default(''),
  name: z.string().default(''),
  practised: z.number().default(0),
  total: z.number().default(0),
})

const practisedVsUnpractisedSchema = z.object({
  practised: z.number().default(0),
  unpractised: z.number().default(0),
})

const averagePassRateSchema = z.object({
  averagePassRate: z.number().default(0),
})

const passRatePerSourceSchema = z.object({
  id: z.number().int().default(0),
  key: z.string().default(''),
  name: z.string().default(''),
  passed: z.number().default(0),
  total: z.number().default(0),
  passRate: z.number().default(0),
})

const bankConfigGroupSchema = z
  .record(z.string(), z.unknown())
  .nullable()
  .transform((value) => value ?? {})

const bankConfigSchema = z.object({
  bankKey: z.string().default(''),
  schema: z
    .record(z.string(), z.unknown())
    .nullable()
    .transform((value) => value ?? {}),
  values: z
    .record(z.string(), bankConfigGroupSchema)
    .nullable()
    .transform((value) => value ?? {}),
  defaults: z
    .record(z.string(), bankConfigGroupSchema)
    .nullable()
    .transform((value) => value ?? {}),
})

/** BankStatusDto is the numeric status the backend writes for a bank: 0 unknown, 1 failed, 2 partial success, 3 success. */
export type BankStatusDto = z.infer<typeof statusSchema>

/** BankMetaDto is one bank's meta: what the manifest declared, plus what the index knows about it. */
export type BankMetaDto = z.infer<typeof bankMetaSchema>

/** SourceDto is one question source of a bank. */
export type SourceDto = z.infer<typeof sourceSchema>

/** ChunkDto is one question: its four documents, and the practice marks a reader puts on it. */
export type ChunkDto = z.infer<typeof chunkSchema>

/** ExportFormatDto lists the archive formats the dialog offers and the one preselected. */
export type ExportFormatDto = z.infer<typeof exportFormatSchema>

/** ExportConfigDto is the export part of the question bank service configuration. */
export type ExportConfigDto = z.infer<typeof exportConfigSchema>

/** ExportResultDto is where an export landed. */
export type ExportResultDto = z.infer<typeof exportResultSchema>

/** VerifyResultDto is what a check found. */
export type VerifyResultDto = z.infer<typeof verifyResultSchema>

/** SyncStateDto is one stored sync state record. */
export type SyncStateDto = z.infer<typeof syncStateSchema>
/** VerificationStateDto is one stored verification state record. */
export type VerificationStateDto = z.infer<typeof verificationStateSchema>
/** PracticeLastWeekDto is one stored hourly practice record. */
export type PracticeLastWeekDto = z.infer<typeof practiceLastWeekSchema>
/** PracticeLastYearDto is one stored yearly practice record. */
export type PracticeLastYearDto = z.infer<typeof practiceLastYearSchema>
/** PassedPerSourceDto is one stored per-chunk verification record. */
export type PassedPerSourceDto = z.infer<typeof passedPerSourceSchema>
/** PractisedSourceDto is one source's practised chunk count. */
export type PractisedSourceDto = z.infer<typeof practisedSourceSchema>
/** PractisedVsUnpractisedDto is the practised/unpractised chunk split of one bank. */
export type PractisedVsUnpractisedDto = z.infer<typeof practisedVsUnpractisedSchema>
/** AveragePassRateDto is the average pass rate across the bank's sources. */
export type AveragePassRateDto = z.infer<typeof averagePassRateSchema>
/** PassRatePerSourceDto is one source's pass rate. */
export type PassRatePerSourceDto = z.infer<typeof passRatePerSourceSchema>

/** BankConfigDto is the schema and grouped values of one bank's configuration. */
export type BankConfigDto = z.infer<typeof bankConfigSchema>

/** BankConfigInputDto writes one config group of one bank. */
export type BankConfigInputDto = {
  bankKey: string
  group: string
  values: Record<string, unknown>
}

/** ImportInputDto is what the import dialog sends. */
export type ImportInputDto = {
  path: string
  pin: boolean
  replace: boolean
}

/** ExportInputDto is what the export dialog sends. */
export type ExportInputDto = {
  bankKey: string
  path: string
  name: string
  format: string
}

/** ChunkMarkInputDto names one question and the mark to set. */
export type ChunkMarkInputDto = {
  bankKey: string
  sourceKey: string
  chunkId: string
  on: boolean
}

/** ChunkPracticeInputDto names one question whose practice attempt is being recorded. */
export type ChunkPracticeInputDto = {
  bankKey: string
  sourceKey: string
  chunkId: string
}

/** RetrieveOptionDto scopes an analysis read to one bank and shapes or narrows its records. */
export type RetrieveOptionDto = {
  bankKey: string
  /** now, len and scan shape the fixed slot list of the status groups. */
  now?: number
  len?: number
  scan?: number
  /** since is the left edge for the derived practice grids and the raw history filter. */
  since?: number
  count?: number
  limit?: number
}

/** SyncStateInputDto is one sync state record to append. */
export type SyncStateInputDto = {
  bankKey: string
  state: number
  timestamp: number
}

/** VerificationStateInputDto is one verification state record to append. */
export type VerificationStateInputDto = {
  bankKey: string
  state: number
  timestamp: number
}

/** PassedPerSourceInputDto is one per-chunk verification record to append. */
export type PassedPerSourceInputDto = {
  bankKey: string
  qsource: number
  qchunk: number
  verifiedState: number
  timestamp: number
}

function parse<T extends z.ZodTypeAny>(schema: T, value: unknown, label: string): z.infer<T> {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    throw new Error(`question bank ${label} rejected: ${parsed.error.message}`)
  }
  return parsed.data
}

const bankListSchema = z.object({
  banks: z
    .array(bankMetaSchema)
    .nullable()
    .transform((value) => value ?? []),
})
const sourceListSchema = z
  .array(sourceSchema)
  .nullable()
  .transform((value) => value ?? [])
const chunkListSchema = z
  .array(chunkSchema)
  .nullable()
  .transform((value) => value ?? [])
const syncStateListSchema = z.array(syncStateSchema).nullable().transform((value) => value ?? [])
const verificationStateListSchema = z
  .array(verificationStateSchema)
  .nullable()
  .transform((value) => value ?? [])
const practiceLastWeekListSchema = z
  .array(practiceLastWeekSchema)
  .nullable()
  .transform((value) => value ?? [])
const practiceLastYearListSchema = z
  .array(practiceLastYearSchema)
  .nullable()
  .transform((value) => value ?? [])
const passedPerSourceListSchema = z
  .array(passedPerSourceSchema)
  .nullable()
  .transform((value) => value ?? [])
const practisedSourceListSchema = z
  .array(practisedSourceSchema)
  .nullable()
  .transform((value) => value ?? [])
const passRatePerSourceListSchema = z
  .array(passRatePerSourceSchema)
  .nullable()
  .transform((value) => value ?? [])

/** QuestionBankService is the contract the question bank page depends on. */
export interface QuestionBankService {
  /** listBanks returns every bank the backend index holds, ordered by pin then insertion. */
  listBanks(): Promise<BankMetaDto[]>
  /** bankMeta returns the meta of one bank. */
  bankMeta(bankKey: string): Promise<BankMetaDto>
  /** listSources returns the sources of one bank. */
  listSources(bankKey: string): Promise<SourceDto[]>
  /** listChunks returns the questions of one source in manifest order. */
  listChunks(bankKey: string, sourceKey: string): Promise<ChunkDto[]>
  /** importBank reads a bank directory and answers the stored bank meta. */
  importBank(input: ImportInputDto): Promise<BankMetaDto>
  /** exportBank writes one bank out to the requested directory. */
  exportBank(input: ExportInputDto): Promise<ExportResultDto>
  /** exportConfig answers the export values the dialog echoes from the configuration document. */
  exportConfig(): Promise<ExportConfigDto>
  /** reloadBank re-reads one bank from disk. */
  reloadBank(bankKey: string): Promise<BankMetaDto>
  /** verifyBank checks a bank and answers what it found. */
  verifyBank(bankKey: string): Promise<VerifyResultDto>
  /** syncBank records a successful sync of one bank. */
  syncBank(bankKey: string): Promise<BankMetaDto>
  /** collectChunk records whether one question is in the collection. */
  collectChunk(input: ChunkMarkInputDto): Promise<ChunkDto>
  /** markChunk records the practice mark of one question. */
  markChunk(input: ChunkMarkInputDto): Promise<ChunkDto>
  /** practiceChunk records one practice attempt of one question and answers its updated chunk row. */
  practiceChunk(input: ChunkPracticeInputDto): Promise<ChunkDto>
  /** recordSyncState appends one sync state record. */
  recordSyncState(input: SyncStateInputDto): Promise<void>
  /** retrieveSyncState answers the fixed length sync slot list of one bank, oldest slot first. */
  retrieveSyncState(options: RetrieveOptionDto): Promise<SyncStateDto[]>
  /** recordVerificationState appends one verification state record. */
  recordVerificationState(input: VerificationStateInputDto): Promise<void>
  /** retrieveVerificationState answers the fixed length verification slot list of one bank, oldest slot first. */
  retrieveVerificationState(options: RetrieveOptionDto): Promise<VerificationStateDto[]>
  /** retrievePracticeLastWeek answers the fixed 7*24 hourly practice grid derived from passed_per_source records. */
  retrievePracticeLastWeek(options: RetrieveOptionDto): Promise<PracticeLastWeekDto[]>
  /** retrievePracticeLastYear answers the daily practice grid of one year derived from passed_per_source records. */
  retrievePracticeLastYear(options: RetrieveOptionDto): Promise<PracticeLastYearDto[]>
  /** retrievePractisedSources answers each source's practised chunk count. */
  retrievePractisedSources(options: RetrieveOptionDto): Promise<PractisedSourceDto[]>
  /** retrievePractisedVsUnpractised answers the practised/unpractised chunk split. */
  retrievePractisedVsUnpractised(options: RetrieveOptionDto): Promise<PractisedVsUnpractisedDto>
  /** recordPassedPerSource appends one per-chunk verification record. */
  recordPassedPerSource(input: PassedPerSourceInputDto): Promise<void>
  /** retrievePassedPerSource answers the stored per-chunk verification history. */
  retrievePassedPerSource(options: RetrieveOptionDto): Promise<PassedPerSourceDto[]>
  /** retrieveAveragePassRate answers the average pass rate of the bank. */
  retrieveAveragePassRate(options: RetrieveOptionDto): Promise<AveragePassRateDto>
  /** retrievePassRatePerSource answers each source's pass rate. */
  retrievePassRatePerSource(options: RetrieveOptionDto): Promise<PassRatePerSourceDto[]>
  /** bankConfig answers the schema and grouped values of one bank's configuration. */
  bankConfig(bankKey: string): Promise<BankConfigDto>
  /** updateBankConfig writes one config group of one bank. */
  updateBankConfig(input: BankConfigInputDto): Promise<BankConfigDto>
  /** updateBankPin pins or unpins one bank. */
  updateBankPin(bankKey: string, pin: boolean): Promise<BankMetaDto>
  /** deleteBank removes one bank from the index and records the removal. */
  deleteBank(bankKey: string): Promise<void>
}

// ownerUID reads the signed in user the backend scopes every question bank row to. The auth pair is stored locally
// and verified by the app shell, so the service wrapper can attach its uid without every component carrying it.
function ownerUID(): string {
  const auth = readAuth()
  if (!auth?.uid) {
    throw new Error('question bank requires a signed in account')
  }
  return auth.uid
}

// retrieveOptionOf attaches the current owner to an analysis read and fills the zero defaults the backend expects.
function retrieveOptionOf(options: RetrieveOptionDto) {
  return {
    uid: ownerUID(),
    bankKey: options.bankKey,
    now: options.now ?? 0,
    len: options.len ?? 0,
    scan: options.scan ?? 0,
    since: options.since ?? 0,
    count: options.count ?? 0,
    limit: options.limit ?? 0,
  }
}

// questionBankService talks to the backend. Every value the page shows comes from the service, so the interface never
// keeps a second bank list, format list or default export directory of its own.
export const questionBankService: QuestionBankService = {
  async listBanks() {
    const parsed = parse(bankListSchema, await QuestionBankBinding.ListBanks({ uid: ownerUID() }), 'bank list')
    return parsed.banks
  },

  async bankMeta(bankKey) {
    return parse(bankMetaSchema, await QuestionBankBinding.BankMeta({ uid: ownerUID(), bankKey }), 'bank meta')
  },

  async listSources(bankKey) {
    return parse(sourceListSchema, await QuestionBankBinding.ListSources({ uid: ownerUID(), bankKey }), 'source list')
  },

  async listChunks(bankKey, sourceKey) {
    return parse(chunkListSchema, await QuestionBankBinding.ListChunks({ uid: ownerUID(), bankKey, sourceKey }), 'chunk list')
  },

  async importBank(input) {
    return parse(bankMetaSchema, await QuestionBankBinding.ImportBank({ ...input, uid: ownerUID() }), 'import')
  },

  async exportBank(input) {
    return parse(exportResultSchema, await QuestionBankBinding.ExportBank({ ...input, uid: ownerUID() }), 'export')
  },

  async exportConfig() {
    return parse(exportConfigSchema, await QuestionBankBinding.ExportConfig(), 'export config')
  },

  async reloadBank(bankKey) {
    return parse(bankMetaSchema, await QuestionBankBinding.ReloadBank({ uid: ownerUID(), bankKey }), 'reload')
  },

  async verifyBank(bankKey) {
    return parse(verifyResultSchema, await QuestionBankBinding.VerifyBank({ uid: ownerUID(), bankKey }), 'verify')
  },

  async syncBank(bankKey) {
    return parse(bankMetaSchema, await QuestionBankBinding.SyncBank({ uid: ownerUID(), bankKey }), 'sync')
  },

  async collectChunk(input) {
    return parse(chunkSchema, await QuestionBankBinding.CollectChunk({ ...input, uid: ownerUID() }), 'collect chunk')
  },

  async markChunk(input) {
    return parse(chunkSchema, await QuestionBankBinding.MarkChunk({ ...input, uid: ownerUID() }), 'mark chunk')
  },

  async practiceChunk(input) {
    return parse(chunkSchema, await QuestionBankBinding.PracticeChunk({ ...input, uid: ownerUID() }), 'practice chunk')
  },

  async recordSyncState(input) {
    await QuestionBankBinding.RecordSyncState({ ...input, uid: ownerUID() })
  },

  async retrieveSyncState(options) {
    return parse(
      syncStateListSchema,
      await QuestionBankBinding.RetrieveSyncState(retrieveOptionOf(options)),
      'sync state',
    )
  },

  async recordVerificationState(input) {
    await QuestionBankBinding.RecordVerificationState({ ...input, uid: ownerUID() })
  },

  async retrieveVerificationState(options) {
    return parse(
      verificationStateListSchema,
      await QuestionBankBinding.RetrieveVerificationState(retrieveOptionOf(options)),
      'verification state',
    )
  },

  async retrievePracticeLastWeek(options) {
    return parse(
      practiceLastWeekListSchema,
      await QuestionBankBinding.RetrievePracticeLastWeek(retrieveOptionOf(options)),
      'practice last week',
    )
  },

  async retrievePracticeLastYear(options) {
    return parse(
      practiceLastYearListSchema,
      await QuestionBankBinding.RetrievePracticeLastYear(retrieveOptionOf(options)),
      'practice last year',
    )
  },

  async retrievePractisedSources(options) {
    return parse(
      practisedSourceListSchema,
      await QuestionBankBinding.RetrievePractisedSources(retrieveOptionOf(options)),
      'practised sources',
    )
  },

  async retrievePractisedVsUnpractised(options) {
    return parse(
      practisedVsUnpractisedSchema,
      await QuestionBankBinding.RetrievePractisedVsUnpractised(retrieveOptionOf(options)),
      'practised vs unpractised',
    )
  },

  async recordPassedPerSource(input) {
    await QuestionBankBinding.RecordPassedPerSource({ ...input, uid: ownerUID() })
  },

  async retrievePassedPerSource(options) {
    return parse(
      passedPerSourceListSchema,
      await QuestionBankBinding.RetrievePassedPerSource(retrieveOptionOf(options)),
      'passed per source',
    )
  },

  async retrieveAveragePassRate(options) {
    return parse(
      averagePassRateSchema,
      await QuestionBankBinding.RetrieveAveragePassRate(retrieveOptionOf(options)),
      'average pass rate',
    )
  },

  async retrievePassRatePerSource(options) {
    return parse(
      passRatePerSourceListSchema,
      await QuestionBankBinding.RetrievePassRatePerSource(retrieveOptionOf(options)),
      'pass rate per source',
    )
  },

  async bankConfig(bankKey) {
    return parse(bankConfigSchema, await QuestionBankBinding.BankConfig({ uid: ownerUID(), bankKey }), 'bank config')
  },

  async updateBankConfig(input) {
    return parse(
      bankConfigSchema,
      await QuestionBankBinding.UpdateBankConfig({ ...input, uid: ownerUID() }),
      'bank config update',
    )
  },

  async updateBankPin(bankKey, pin) {
    return parse(bankMetaSchema, await QuestionBankBinding.UpdateBankPin({ uid: ownerUID(), bankKey, pin }), 'bank pin update')
  },

  async deleteBank(bankKey) {
    await QuestionBankBinding.DeleteBank({ uid: ownerUID(), bankKey })
  },
}

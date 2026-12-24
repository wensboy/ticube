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

const sourceAnalysisSchema = z.object({
  key: z.string(),
  name: z.string(),
  total: z.number().default(0),
  practised: z.number().default(0),
  practiceCount: z.number().default(0),
})

const analysisSchema = z.object({
  total: z.number().default(0),
  collected: z.number().default(0),
  marked: z.number().default(0),
  practised: z.number().default(0),
  sources: z
    .array(sourceAnalysisSchema)
    .nullable()
    .transform((value) => value ?? []),
})

const bankConfigSchema = z.object({
  bankKey: z.string().default(''),
  verifier: z.string().default('strict'),
  updateMode: z.string().default('manual'),
  updateEndpoint: z.string().default(''),
  updateInterval: z.number().default(0),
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

/** AnalysisDto is the practice figures of one bank. */
export type AnalysisDto = z.infer<typeof analysisSchema>

/** BankConfigDto is the program side control set of a bank. */
export type BankConfigDto = z.infer<typeof bankConfigSchema>

/** BankConfigInputDto carries the fields one save may rewrite. */
export type BankConfigInputDto = {
  bankKey: string
  verifier: string
  updateMode: string
  updateEndpoint: string
  updateInterval: number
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
  /** analysis answers the practice figures of one bank. */
  analysis(bankKey: string): Promise<AnalysisDto>
  /** bankConfig answers the program side controls of one bank. */
  bankConfig(bankKey: string): Promise<BankConfigDto>
  /** updateBankConfig writes the program side controls of one bank. */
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

  async analysis(bankKey) {
    return parse(analysisSchema, await QuestionBankBinding.Analysis({ uid: ownerUID(), bankKey }), 'analysis')
  },

  async bankConfig(bankKey) {
    return parse(bankConfigSchema, await QuestionBankBinding.BankConfig({ uid: ownerUID(), bankKey }), 'bank config')
  },

  async updateBankConfig(input) {
    return parse(bankConfigSchema, await QuestionBankBinding.UpdateBankConfig({ ...input, uid: ownerUID() }), 'bank config update')
  },

  async updateBankPin(bankKey, pin) {
    return parse(bankMetaSchema, await QuestionBankBinding.UpdateBankPin({ uid: ownerUID(), bankKey, pin }), 'bank pin update')
  },

  async deleteBank(bankKey) {
    await QuestionBankBinding.DeleteBank({ uid: ownerUID(), bankKey })
  },
}

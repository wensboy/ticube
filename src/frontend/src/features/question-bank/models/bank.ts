/** BankStatus is the numeric state shared by sync and verification. */
export type BankStatus = 0 | 1 | 2 | 3

/** BANK_STATUS names the shared status scale: 0 unknown, 1 failed, 2 partial success, 3 success. */
export const BANK_STATUS = {
  unknown: 0,
  failed: 1,
  partial: 2,
  success: 3,
} as const

/** BankSyncStatus says whether the bank has a persisted mapping in the database. */
export type BankSyncStatus = BankStatus

/** BankVerifyStatus says how many of the bank's config files parsed. */
export type BankVerifyStatus = BankStatus

/** QuestionChunk is one parsed question block inside a source. */
export type QuestionChunk = {
  /** qchunk is the database row id used by the analysis records. */
  qchunk: number
  /** id is unique inside the source, shaped like the manifest's qchunks[].id. */
  id: string
  /** question is the prompt line the list shows. */
  question: string
  /** collected is whether the question was saved into the collection. */
  collected: boolean
  /** marked is the practice mark, set while working through the bank. */
  marked: boolean
  /** lastPracticed is when the question was last answered, or null while it has never been. */
  lastPracticed: string | null
  /** practiceCount is how many times it has been answered; zero is a value, not a missing one. */
  practiceCount: number
}

/** QuestionSource is one parsed origin of the bank's questions. */
export type QuestionSource = {
  /** qsource is the database row id used by the analysis records. */
  qsource: number
  /** key is stable inside one bank. */
  key: string
  /** name is the file, chapter or workbook the questions came from. */
  name: string
  /** count is how many questions that source contributed. */
  count: number
  /** questionType is the manifest's question type, e.g. single.choice. */
  questionType: string
  /** description is the source's own summary, printed in full. */
  description: string
  /** chunks are the parsed question blocks the collapsible list shows. */
  chunks: QuestionChunk[]
}

/** BankVerifier picks how strictly a bank's config files are checked. */
export type BankVerifier = 'strict' | 'lenient' | 'none'

/** BankUpdateMode says how the program refreshes a bank. */
export type BankUpdateMode = 'manual' | 'pull' | 'push'

/**
 * BankConfig holds the program side controls of a bank. The bank's own manifest never carries them: they belong to
 * how this application manages the bank, not to the bank itself.
 */
export type BankConfig = {
  /** exportPath is where an export lands. */
  exportPath: string
  /** verifier picks how strictly the config files are checked. */
  verifier: BankVerifier
  /** updateMode says how the bank is refreshed. */
  updateMode: BankUpdateMode
  /** updateEndpoint is the address a pull reads from, empty when the mode does not pull. */
  updateEndpoint: string
  /** updateInterval is the minutes between automatic pulls; 0 disables them. */
  updateInterval: number
}

/** QuestionBank is one shelf entry: what the control panel lists and the canvas opens. */
export type QuestionBank = {
  /** key is the stable identifier the selection is stored under. */
  key: string
  /** name labels the list row and the canvas header. The backend owns the wording. */
  name: string
  /** description is the summary the row prints under its name. */
  description: string
  /** version is the manifest's declared version string. */
  version: string
  /** author is the manifest's declared author. */
  author: string
  /** tags are free labels the row prints as badges. */
  tags: string[]
  /**
   * pinnedAt is when the bank was pinned, or undefined when it is not. The moment doubles as the ordering key: the
   * list floats pinned banks to the top, most recently pinned first.
   */
  pinnedAt?: number
  /** syncStatus is the numeric sync outcome: 0 unknown, 1 failed, 2 partial success, 3 success. */
  syncStatus: BankSyncStatus
  /** verifyStatus is the numeric verification outcome on the same 0 to 3 scale. */
  verifyStatus: BankVerifyStatus
  /** sources are the origins the parser recognised; a bank that parsed none keeps an empty list. */
  sources: QuestionSource[]
  /** path is the absolute directory the bank was imported from. */
  path: string
  /** extra holds the manifest's additional metadata, rendered as a table. */
  extra: Record<string, unknown>
  /** config is the program side control set. */
  config: BankConfig
}

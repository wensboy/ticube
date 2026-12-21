import type { JSONContent } from '@tiptap/react'
import type { BoardQuestion, BoardQuestionKind } from '@/features/board/models/question'
import { answerIndices } from '@/features/board/libs/verdicts'
import type {
  BankConfig,
  BankSyncStatus,
  BankUpdateMode,
  BankVerifier,
  BankVerifyStatus,
  QuestionBank,
  QuestionChunk,
  QuestionSource,
} from '@/features/question-bank/models/bank'
import {
  questionBankService,
  type BankConfigDto,
  type BankMetaDto,
  type ChunkDto,
  type SourceDto,
} from '@/services/biz/questionbank'

/**
 * The backend speaks DTOs and the page speaks its own models. These functions turn the answer into the two models the
 * application reads, so an imported bank and a freshly loaded bank are the same thing everywhere above this line.
 */

/** parseDocument reads one document, or answers undefined when the file was missing or is not JSON. */
function parseDocument(text: string): JSONContent | undefined {
  if (!text.trim()) {
    return undefined
  }
  try {
    return JSON.parse(text) as JSONContent
  } catch {
    return undefined
  }
}

/** syncStatusOf narrows the backend's sync status string onto the model union. */
function syncStatusOf(value: string): BankSyncStatus {
  return value === 'ok' ? 'ok' : 'failed'
}

/** verifyStatusOf narrows the backend's verify status string onto the model union. */
function verifyStatusOf(value: string): BankVerifyStatus {
  return value === 'ok' || value === 'partial' ? value : 'failed'
}

/** verifierOf narrows the backend's verifier string onto the model union. */
function verifierOf(value: string): BankVerifier {
  return value === 'lenient' || value === 'none' ? value : 'strict'
}

/** updateModeOf narrows the backend's update mode string onto the model union. */
function updateModeOf(value: string): BankUpdateMode {
  return value === 'pull' || value === 'push' ? value : 'manual'
}

/** chunkOf turns one backend question into the row the source table shows. */
function chunkOf(dto: ChunkDto): QuestionChunk {
  return {
    id: dto.id,
    question: dto.question,
    collected: dto.collected,
    marked: dto.marked,
    lastPracticed: dto.lastPracticed || null,
    practiceCount: dto.practiceCount,
  }
}

/** sourceOf turns one source and its chunks into the chapter the page lists. */
function sourceOf(dto: SourceDto, chunks: ChunkDto[]): QuestionSource {
  return {
    key: dto.key,
    name: dto.name,
    count: dto.count,
    questionType: dto.questionType,
    description: dto.description,
    chunks: chunks.map(chunkOf),
  }
}

/** toBankConfig turns the backend controls into the model config. */
export function toBankConfig(dto?: BankConfigDto, exportPath = ''): BankConfig {
  return {
    exportPath,
    verifier: verifierOf(dto?.verifier ?? 'strict'),
    updateMode: updateModeOf(dto?.updateMode ?? 'manual'),
    updateEndpoint: dto?.updateEndpoint ?? '',
    updateInterval: dto?.updateInterval ?? 0,
  }
}

/** toQuestionBank turns one backend answer into the shelf entry the bank page lists. */
export function toQuestionBank(
  meta: BankMetaDto,
  sources: { source: SourceDto; chunks: ChunkDto[] }[],
  config?: BankConfigDto,
): QuestionBank {
  return {
    key: meta.key,
    name: meta.name,
    description: meta.description,
    version: meta.version,
    author: meta.author,
    tags: meta.tags,
    pinnedAt: meta.pin ? 1 : undefined,
    syncStatus: syncStatusOf(meta.syncStatus),
    verifyStatus: verifyStatusOf(meta.verifyStatus),
    sources: sources.map((view) => sourceOf(view.source, view.chunks)),
    path: meta.path,
    extra: meta.extra,
    config: toBankConfig(config),
  }
}

/**
 * questionsOfChunks turns every chunk into the question the board draws.
 *
 * The documents are carried through as they arrived, and the answer is one of them: a bank ships answer.json with the
 * verdict written onto each option, so the board shows that document rather than comparing picks against a key it was
 * never given. The string fields stay empty - the documents are what the panels render.
 */
export function questionsOfChunks(chunks: ChunkDto[]): BoardQuestion[] {
  return chunks.map((chunk) => {
    const preceding = parseDocument(chunk.preceding)
    const prompt = parseDocument(chunk.prompt)
    const following = parseDocument(chunk.following)
    const answer = parseDocument(chunk.answer)

    return {
      id: chunk.id,
      questionType: chunk.questionType as BoardQuestionKind,
      preceding: '',
      prompt: chunk.question,
      following: [],
      // The key lives as the correct verdicts of the answer document; derive the numeric key from it so a check can
      // compare the reader's picks with the answer.
      answer: answerIndices(answer),
      remark: '',
      docs: { preceding, prompt, following, answer },
    }
  })
}

/** LoadedBank is one backend bank converted to the page model plus the questions its sources carry. */
export type LoadedBank = {
  bank: QuestionBank
  questions: Record<string, BoardQuestion[]>
}

/** loadQuestionBankView asks the backend for everything the page needs to show one bank. */
export async function loadQuestionBankView(meta: BankMetaDto): Promise<LoadedBank> {
  const [sources, config] = await Promise.all([
    questionBankService.listSources(meta.key),
    questionBankService.bankConfig(meta.key),
  ])
  const views = await Promise.all(
    sources.map(async (source) => ({
      source,
      chunks: await questionBankService.listChunks(meta.key, source.key),
    })),
  )

  const questions: Record<string, BoardQuestion[]> = {}
  for (const view of views) {
    questions[view.source.key] = questionsOfChunks(view.chunks)
  }

  return { bank: toQuestionBank(meta, views, config), questions }
}

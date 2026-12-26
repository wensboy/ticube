import type { BoardQuestion } from '@/features/board/models/question'
import {
  docFromAnswer,
  docFromFollowing,
  docFromReference,
  docFromText,
} from '@/features/board/libs/questionDoc'
import { BANK_STATUS, type QuestionBank, type QuestionChunk, type QuestionSource } from '@/features/question-bank/models/bank'
import type { SeedBank, SeedQuestion, SeedSource } from '@/mocks/question-bank/types'

/**
 * build turns seeds into the two models the application reads.
 *
 * The seed is what a person writes; the bank row is what the shelf lists and the question is what the board pages
 * through. Keeping the conversion here means the demo data never has to spell out a chunk's practice columns or a
 * question's language map by hand.
 */

/** chunkOf is the row the source table shows for one question. */
function chunkOf(question: SeedQuestion): QuestionChunk {
  return {
    qchunk: 0,
    id: question.id,
    // The table prints the prompt, in the language the bank was authored in.
    question: question.prompt.en,
    collected: question.collected ?? false,
    marked: question.marked ?? false,
    lastPracticed: question.lastPracticed ?? null,
    practiceCount: question.practiceCount ?? 0,
  }
}

/** sourceOf is one chapter as the bank page lists it. */
function sourceOf(source: SeedSource): QuestionSource {
  return {
    qsource: 0,
    key: source.key,
    name: source.name,
    count: source.questions.length,
    questionType: source.questionType,
    description: source.description,
    chunks: source.questions.map(chunkOf),
  }
}

/**
 * questionOf is one question as the board draws it, with its translations carried alongside.
 *
 * The documents are built here rather than when the board opens the question: a bank on disk holds four files per
 * question, and a bank in this package is meant to be the same thing. Building them at the source is what makes the
 * mock and an imported bank interchangeable - the board reads `docs` for both, and an export has documents to write.
 *
 * A choice question's answer document is left out on purpose: its verdict depends on what the reader picked, so it is
 * computed at check time from the key. A written answer is a document of its own and ships with the question.
 */
export function questionOf(question: SeedQuestion): BoardQuestion {
  const base: BoardQuestion = {
    id: question.id,
    questionType: question.questionType,
    preceding: question.preceding.en,
    prompt: question.prompt.en,
    following: (question.options ?? []).map((option) => option.en),
    answer: question.answer ?? [],
    remark: question.remark,
    precedingI18n: { 'zh-CN': question.preceding.zh },
    promptI18n: { 'zh-CN': question.prompt.zh },
    ...(question.options
      ? { followingI18n: { 'zh-CN': question.options.map((option) => option.zh) } }
      : {}),
  }

  const written = question.questionType === 'descriptive' || question.questionType === 'program'
  return {
    ...base,
    docs: {
      preceding: docFromReference(base),
      prompt: docFromText(base.prompt, base.promptI18n),
      following: docFromFollowing(base),
      ...(written ? { answer: docFromAnswer(base) } : {}),
    },
  }
}

/** bankOf is one shelf entry: the manifest's own fields plus the sources the parser found. */
export function bankOf(seed: SeedBank): QuestionBank {
  return {
    key: seed.key,
    name: seed.name,
    description: seed.description,
    version: seed.version,
    author: seed.author,
    tags: seed.tags,
    syncStatus: BANK_STATUS.success,
    verifyStatus: BANK_STATUS.success,
    sources: seed.sources.map(sourceOf),
    path: seed.path,
    extra: seed.extra,
    config: {
      exportPath: '',
      verifier: 'strict',
      updateMode: 'manual',
      updateEndpoint: '',
      updateInterval: 0,
    },
  }
}

/** questionsOf answers every question of one seed bank, in source order. */
export function questionsOf(seed: SeedBank): BoardQuestion[] {
  return seed.sources.flatMap((source) => source.questions.map(questionOf))
}

/** questionsOfSource answers the questions of one chapter. */
export function questionsOfSource(seed: SeedBank, sourceKey: string): BoardQuestion[] {
  const source = seed.sources.find((entry) => entry.key === sourceKey)
  return source ? source.questions.map(questionOf) : []
}

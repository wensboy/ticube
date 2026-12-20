import type { BoardQuestion } from '@/features/board/models/question'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import { bankOf, questionsOfSource } from '@/mocks/question-bank/build'
import { computerOrganizationBank } from '@/mocks/question-bank/banks/computer-organization'
import { dataStructuresBank } from '@/mocks/question-bank/banks/data-structures'
import { networkingBank } from '@/mocks/question-bank/banks/networking'
import { operatingSystemsBank } from '@/mocks/question-bank/banks/operating-systems'
import type { SeedBank } from '@/mocks/question-bank/types'

/**
 * QuestionBankService is the seam the pages talk to.
 *
 * Every call here answers synchronously from seeds, which is what a demo needs; a real implementation replaces this
 * object and nothing above it changes. The two things it must keep are the shapes - a shelf of banks, and the
 * questions of one source - not the way they are stored.
 */
export type QuestionBankService = {
  /** listBanks is the shelf the question bank page lists. */
  listBanks: () => QuestionBank[]
  /** questionsOfSource is the queue the board pages through for one source. */
  questionsOfSource: (sourceKey: string) => BoardQuestion[]
  /** sourcesOf answers the chapters of one bank, for the board's source selector. */
  sourcesOf: (bankKey: string) => { key: string; name: string; bankKey: string; bankName: string }[]
}

/** seeds are the demo banks, in the order the shelf shows them. */
export const questionBankSeeds: SeedBank[] = [
  dataStructuresBank,
  computerOrganizationBank,
  networkingBank,
  operatingSystemsBank,
]

/** questionBankMockService answers from the seeds. */
export const questionBankMockService: QuestionBankService = {
  listBanks: () => questionBankSeeds.map(bankOf),

  questionsOfSource: (sourceKey) => {
    for (const seed of questionBankSeeds) {
      if (seed.sources.some((source) => source.key === sourceKey)) {
        return questionsOfSource(seed, sourceKey)
      }
    }
    return []
  },

  sourcesOf: (bankKey) => {
    const seed = questionBankSeeds.find((entry) => entry.key === bankKey)
    if (!seed) {
      return []
    }
    return seed.sources.map((source) => ({
      key: source.key,
      name: source.name,
      bankKey: seed.key,
      bankName: seed.name,
    }))
  },
}

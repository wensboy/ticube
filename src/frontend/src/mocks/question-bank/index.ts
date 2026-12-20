// The demo question bank: four subjects, each a shelf entry with chapters and questions behind it.
//
//   types.ts     what a bank author writes (one text per language, one entry per option)
//   banks/       the content itself, one file per subject
//   build.ts     seeds to the two models the application reads
//   service.ts   the seam a real backend replaces
//
// Nothing here renders. The pages ask the service for a shelf or for the questions of one source, which is the same
// pair of calls a backend would answer.

export { questionBankMockService, questionBankSeeds } from '@/mocks/question-bank/service'
export type { QuestionBankService } from '@/mocks/question-bank/service'
export { questionOf } from '@/mocks/question-bank/build'
export type { SeedBank, SeedQuestion, SeedSource, SeedText } from '@/mocks/question-bank/types'

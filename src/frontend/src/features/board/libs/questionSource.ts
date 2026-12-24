import type { BoardQuestion } from '@/features/board/models/question'
import { loadBoardQuestions } from '@/mocks'

/**
 * Imported questions live beside the built in ones.
 *
 * A bank that was imported at runtime is not a fixture, so it cannot live in the mock package: it is registered here
 * when the import finishes, and the board asks this module for a source's questions rather than asking the mocks
 * directly. A real backend replaces both halves with one call.
 */
const imported = new Map<string, BoardQuestion[]>()

/** sourceRegistryKey scopes a source inside its bank: two banks may reuse the same source key. */
function sourceRegistryKey(bankKey: string, sourceKey: string): string {
  return `${bankKey}\x00${sourceKey}`
}

/** registerSourceQuestions stores the questions of one imported source under its bank and source keys. */
export function registerSourceQuestions(bankKey: string, sourceKey: string, questions: BoardQuestion[]): void {
  imported.set(sourceRegistryKey(bankKey, sourceKey), questions)
}

/** questionsOfSource answers the questions of one source, imported or built in. */
export function questionsOfSource(bankKey: string, sourceKey: string): BoardQuestion[] {
  return imported.get(sourceRegistryKey(bankKey, sourceKey)) ?? loadBoardQuestions(sourceKey)
}

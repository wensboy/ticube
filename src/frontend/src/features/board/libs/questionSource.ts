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

/** registerSourceQuestions stores the questions of one imported source. */
export function registerSourceQuestions(sourceKey: string, questions: BoardQuestion[]): void {
  imported.set(sourceKey, questions)
}

/** questionsOfSource answers the questions of one source, imported or built in. */
export function questionsOfSource(sourceKey: string): BoardQuestion[] {
  return imported.get(sourceKey) ?? loadBoardQuestions(sourceKey)
}

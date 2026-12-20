import type { QuestionBankAnalysis } from '@/features/question-bank/models/analysis'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import type { BoardQuestion } from '@/features/board/models/question'
import type { QuestionTypeDto, QuestionTypeInput } from '@/services/biz/questiontype'
import { questionBankAnalysisMock } from './analysis.mock'
import { questionBanksMock } from './question-bank.mock'
import { boardQuestionsMock } from './board.mock'
import { createQuestionTypeMock, listQuestionTypesMock, removeQuestionTypeMock, updateQuestionTypeMock } from './questiontype.mock'

// mocksEnabled is resolved once at startup; the switch never leaks into business components.
const mocksEnabled = import.meta.env.VITE_ENABLE_MOCK === 'true'

// There is no account or session mock: both talk to the database the store already opened, so a mock would only
// hide a broken migration.

// loadQuestionBanks returns the shelf the question bank page lists.
export function loadQuestionBanks(): QuestionBank[] {
  return mocksEnabled ? questionBanksMock : []
}

// loadQuestionBankAnalysis answers with every metric the analysis tab draws for one bank.
export function loadQuestionBankAnalysis(bank: QuestionBank): QuestionBankAnalysis {
  if (!mocksEnabled) {
    return {
      statusDays: [],
      weekHours: [],
      yearDays: [],
      sources: [],
      totalSources: 0,
      practisedSources: 0,
      averagePassRate: 0,
    }
  }
  return questionBankAnalysisMock(bank)
}

// loadBoardQuestions returns the queue the practice board pages through.
export function loadBoardQuestions(): BoardQuestion[] {
  return mocksEnabled ? boardQuestionsMock : []
}

// The questionType reads answer with the same shape the backend will return, so swapping the implementation in
// services/biz/questiontype.ts needs no change above it. An empty list is what a real build shows until the backend serves
// one, which is the state the shell already handles.

// listQuestionTypes returns the question types the switcher offers.
export function listQuestionTypes(): QuestionTypeDto[] {
  return mocksEnabled ? listQuestionTypesMock() : []
}

// createQuestionType stores one question type and answers with the stored row.
export function createQuestionType(input: QuestionTypeInput): QuestionTypeDto {
  if (!mocksEnabled) {
    throw new Error('questionType create is not wired to the backend yet')
  }
  return createQuestionTypeMock(input)
}

// updateQuestionType rewrites one question type and answers with the stored row.
export function updateQuestionType(key: string, input: QuestionTypeInput): QuestionTypeDto {
  if (!mocksEnabled) {
    throw new Error('questionType update is not wired to the backend yet')
  }
  return updateQuestionTypeMock(key, input)
}

// removeQuestionType drops one question type.
export function removeQuestionType(key: string): void {
  if (!mocksEnabled) {
    throw new Error('questionType remove is not wired to the backend yet')
  }
  removeQuestionTypeMock(key)
}

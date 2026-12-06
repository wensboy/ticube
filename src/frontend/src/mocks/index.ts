import type { DetailProfileValues, ProfileValues } from '@/features/account/models/schema'
import type { OnlineDay, SessionRecord } from '@/features/account/models/session'
import type { QuestionBankAnalysis } from '@/features/question-bank/models/analysis'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import type { BoardQuestion } from '@/features/board/models/question'
import type { TitypeDto, TitypeInput } from '@/services/titype'
import {
  accountAvatarMock,
  accountDetailProfileMock,
  accountPasswordMock,
  accountProfileMock,
} from './account.mock'
import { questionBankAnalysisMock } from './analysis.mock'
import { questionBanksMock } from './question-bank.mock'
import { onlineDaysMock, sessionRecordsMock } from './session.mock'
import { boardQuestionsMock } from './board.mock'
import { createTitypeMock, listTitypesMock, removeTitypeMock, updateTitypeMock } from './titype.mock'

// mocksEnabled is resolved once at startup; the switch never leaks into business components.
const mocksEnabled = import.meta.env.VITE_ENABLE_MOCK === 'true'

// There is no auth mock: the session service talks to the database the store already opened, so a mock would
// only hide a broken migration.

// loadAccountProfile returns the profile form defaults.
export function loadAccountProfile(): ProfileValues {
  if (mocksEnabled) {
    return accountProfileMock
  }
  return { uid: '', uname: '', uaccount: '' }
}

// loadAccountDetailProfile returns the detail profile form defaults.
export function loadAccountDetailProfile(): DetailProfileValues {
  if (mocksEnabled) {
    return accountDetailProfileMock
  }
  return { nickname: '', phone: '', email: '', gender: '', signature: '' }
}

// loadAccountAvatar returns the avatar shown before the user picks a file.
export function loadAccountAvatar(): string {
  return mocksEnabled ? accountAvatarMock : ''
}

// loadSessionRecords returns the sign in history, newest first.
export function loadSessionRecords(): SessionRecord[] {
  return mocksEnabled ? sessionRecordsMock : []
}

// loadOnlineDays returns one online entry per day of the requested year.
export function loadOnlineDays(year: number): OnlineDay[] {
  return mocksEnabled ? onlineDaysMock(year) : []
}

// deleteAccount answers whether the password matches, which is the check the real endpoint performs before it
// removes the row.
export function deleteAccount(password: string): boolean {
  if (!mocksEnabled) {
    throw new Error('account deletion is not wired to the backend yet')
  }
  return password === accountPasswordMock
}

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

// The titype reads answer with the same shape the backend will return, so swapping the implementation in
// services/titype.ts needs no change above it. An empty list is what a real build shows until the backend serves
// one, which is the state the shell already handles.

// listTitypes returns the question types the switcher offers.
export function listTitypes(): TitypeDto[] {
  return mocksEnabled ? listTitypesMock() : []
}

// createTitype stores one question type and answers with the stored row.
export function createTitype(input: TitypeInput): TitypeDto {
  if (!mocksEnabled) {
    throw new Error('titype create is not wired to the backend yet')
  }
  return createTitypeMock(input)
}

// updateTitype rewrites one question type and answers with the stored row.
export function updateTitype(key: string, input: TitypeInput): TitypeDto {
  if (!mocksEnabled) {
    throw new Error('titype update is not wired to the backend yet')
  }
  return updateTitypeMock(key, input)
}

// removeTitype drops one question type.
export function removeTitype(key: string): void {
  if (!mocksEnabled) {
    throw new Error('titype remove is not wired to the backend yet')
  }
  removeTitypeMock(key)
}

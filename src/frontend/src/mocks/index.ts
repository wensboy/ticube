import type { ProfileValues } from '@/features/account/models/schema'
import type { TitypeDto, TitypeInput } from '@/services/titype'
import { accountAvatarMock, accountProfileMock } from './account.mock'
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

// loadAccountAvatar returns the avatar shown before the user picks a file.
export function loadAccountAvatar(): string {
  return mocksEnabled ? accountAvatarMock : ''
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

import type { DetailProfileValues, ProfileValues } from '@/features/account/models/schema'

// The mock profile mirrors the shape the real service will return.
export const accountProfileMock: ProfileValues = {
  uid: 'uid-8f2c1e',
  uname: 'moty',
  uaccount: 'moty@lightpc.local',
}

// accountDetailProfileMock covers the columns of user_profiles the base card does not show. The values match the
// check constraint on gender, so a saved document would pass the table as it stands.
export const accountDetailProfileMock: DetailProfileValues = {
  nickname: 'moty',
  phone: '13800000000',
  email: 'moty@lightpc.local',
  gender: 'other',
  signature: 'Practice makes progress.',
}

// accountPasswordMock stands in for the hash the backend compares against. It is a fixture for the demo build, not
// a secret: once the real endpoint lands, the comparison moves there and this constant goes away.
export const accountPasswordMock = 'lightpc'

// accountAvatarMock reuses the bundled avatar so the placeholder renders offline.
export const accountAvatarMock = '/avatar-moty.png'

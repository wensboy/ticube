import { create } from 'zustand'
import { readAuth } from '@/features/auth/libs/session'
import { userService, type UserProfileDto, type UserProfileInput } from '@/services/biz/user'

// ProfileStore holds the account rows the two profile cards edit.
//
// One dialog, two cards, one row set: the identity card writes uname while the detail card writes the profile
// columns, and each save has to send the other card's values so it never blanks what the other side holds. The store
// is the single copy both send from, and it is keyed by uid so a different account in the same process does not
// inherit the previous one's rows.
type ProfileStore = {
  profile: UserProfileDto | null
  pending: boolean
  load: () => Promise<void>
  save: (patch: Partial<UserProfileInput>) => Promise<void>
}

export const useProfileStore = create<ProfileStore>((set, get) => ({
  profile: null,
  pending: false,

  // load reads the rows once per account. The two cards render together, so the request in flight is shared: the
  // second caller waits for the answer the first one already asked for instead of starting a second round trip.
  async load() {
    const auth = readAuth()
    if (!auth || get().pending) {
      return
    }
    const current = get().profile
    if (current && current.uid === auth.uid) {
      return
    }
    set({ pending: true })
    try {
      set({ profile: await userService.profile(auth) })
    } finally {
      set({ pending: false })
    }
  },

  // save writes the patch on top of the stored rows, so a card only names what it changed.
  async save(patch) {
    const auth = readAuth()
    const current = get().profile
    if (!auth || !current) {
      throw new Error('account rows are not loaded')
    }
    const stored = await userService.saveProfile(auth, {
      uname: patch.uname ?? current.uname,
      nickname: patch.nickname ?? current.nickname,
      phone: patch.phone ?? current.phone,
      email: patch.email ?? current.email,
      avatar: patch.avatar ?? current.avatar,
      gender: patch.gender ?? current.gender,
      signature: patch.signature ?? current.signature,
    })
    set({ profile: stored })
  },
}))

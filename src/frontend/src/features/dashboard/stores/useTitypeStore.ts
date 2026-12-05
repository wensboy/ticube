import { create } from 'zustand'
import { titypeService, type TitypeDto, type TitypeInput } from '@/services/titype'

/** TitypeStatus is how far the list has come; the shell renders the switcher placeholder until it is ready. */
export type TitypeStatus = 'idle' | 'loading' | 'ready' | 'failed'

type TitypeStore = {
  titypes: TitypeDto[]
  status: TitypeStatus
  /** selectedKey is the question type the inset content follows; an empty list leaves it blank. */
  selectedKey: string
  /** load reads the list once; a repeated call is a no-op while a read is in flight or already settled. */
  load: () => Promise<void>
  /** create appends one question type and switches to it. A rejected write leaves the list untouched. */
  create: (input: TitypeInput) => Promise<void>
  /** update rewrites one question type in place, keeping its key and the current selection. */
  update: (key: string, input: TitypeInput) => Promise<void>
  /** remove drops one question type and hands the selection to the first survivor. */
  remove: (key: string) => Promise<void>
  /** select switches the current question type. An unknown key is ignored. */
  select: (key: string) => void
}

// useTitypeStore owns the question type list and the current selection. The selection lives here rather than in
// the switcher because the sidebar keeps its navigation while only the inset re-renders around the choice.
//
// The list arrives from the backend, so the selection rules follow what it can answer: an account that has added
// nothing gets an empty list and no selection, and any list that is not empty lands on its first row. The same rule
// applies after a delete, which is why removing the last row and signing into a fresh account end in one state.
export const useTitypeStore = create<TitypeStore>((set, get) => ({
  titypes: [],
  status: 'idle',
  selectedKey: '',

  load: async () => {
    const status = get().status
    if (status === 'loading' || status === 'ready') {
      return
    }
    set({ status: 'loading' })
    try {
      const titypes = await titypeService.list()
      set((state) => ({
        titypes,
        status: 'ready',
        // A reload keeps the current choice as long as the backend still returns it, otherwise the first row wins.
        selectedKey: titypes.some((titype) => titype.key === state.selectedKey)
          ? state.selectedKey
          : (titypes[0]?.key ?? ''),
      }))
    } catch {
      // A failed read keeps whatever the interface already shows: an empty switcher would be worse than a stale one.
      set({ status: 'failed' })
    }
  },

  create: async (input) => {
    const created = await titypeService.create(input)
    set((state) => ({
      titypes: [...state.titypes, created],
      status: 'ready',
      // The new row becomes current: adding it is the intent the dialog just carried out, so the switcher and the
      // inset move to it instead of leaving the user to hunt for it in the list.
      selectedKey: created.key,
    }))
  },

  update: async (key, input) => {
    const updated = await titypeService.update(key, input)
    set((state) => ({
      titypes: state.titypes.map((titype) => (titype.key === updated.key ? updated : titype)),
    }))
  },

  remove: async (key) => {
    await titypeService.remove(key)
    set((state) => {
      const titypes = state.titypes.filter((titype) => titype.key !== key)
      return {
        titypes,
        // The removed row takes the selection with it: the first survivor takes over, and the last delete leaves
        // nothing selected, exactly like an account that never added a question type.
        selectedKey:
          state.selectedKey === key ? (titypes[0]?.key ?? '') : state.selectedKey,
      }
    })
  },

  select: (key) => {
    if (!get().titypes.some((titype) => titype.key === key)) {
      return
    }
    set({ selectedKey: key })
  },
}))

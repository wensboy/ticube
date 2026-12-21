import { create } from 'zustand'
import { readAuth } from '@/features/auth/libs/session'
import {
  questionTypeService,
  type QuestionTypeDto,
  type QuestionTypeInput,
  type QuestionTypeListDto,
} from '@/services/biz/questiontype'

/** QuestionTypeStatus is how far the list has come; the shell renders the switcher placeholder until it is ready. */
export type QuestionTypeStatus = 'idle' | 'loading' | 'ready' | 'failed'

type QuestionTypeStore = {
  questionTypes: QuestionTypeDto[]
  /** ownerUID is the account the cached rows belong to, so a different account never inherits them. */
  ownerUID: string
  status: QuestionTypeStatus
  /** selectedKey is the question type the inset content follows; an empty list leaves it blank. */
  selectedKey: string
  /** load reads the list once; a repeated call is a no-op while a read is in flight or already settled. */
  load: () => Promise<void>
  /** reload re-reads the list even when it is already settled, which is how a setting change reaches the switcher. */
  reload: () => Promise<void>
  /** create appends one question type and switches to it. A rejected write leaves the list untouched. */
  create: (input: QuestionTypeInput) => Promise<void>
  /** update rewrites one question type in place, keeping its key and the current selection. */
  update: (key: string, input: QuestionTypeInput) => Promise<void>
  /** remove drops one question type and hands the selection to the first survivor. */
  remove: (key: string) => Promise<void>
  /** select switches the current question type. An unknown key is ignored. */
  select: (key: string) => void
}

// useQuestionTypeStore owns the question type list and the current selection. The selection lives here rather than in
// the switcher because the sidebar keeps its navigation while only the inset re-renders around the choice.
//
// The list arrives from the backend, so the selection rules follow what it can answer: an account that has added
// nothing gets an empty list and no selection, and any list that is not empty lands on its first row. The same rule
// applies after a delete, which is why removing the last row and signing into a fresh account end in one state.
// visibleQuestionTypes applies the aggregated DTO's setting: internal entries are only shown when enabled, while user
// rows are always kept.
function visibleQuestionTypes(dto: QuestionTypeListDto): QuestionTypeDto[] {
  return dto.enableInternal
    ? dto.questionTypes
    : dto.questionTypes.filter((questionType) => !questionType.internal)
}

let reloadSequence = 0

export const useQuestionTypeStore = create<QuestionTypeStore>((set, get) => ({
  questionTypes: [],
  ownerUID: '',
  status: 'idle',
  selectedKey: '',

  load: async () => {
    const auth = readAuth()
    if (!auth?.uid) {
      if (get().ownerUID || get().questionTypes.length > 0) {
        set({ ownerUID: '', questionTypes: [], selectedKey: '', status: 'idle' })
      }
      return
    }
    const status = get().status
    if (get().ownerUID === auth.uid && (status === 'loading' || status === 'ready')) {
      return
    }
    await get().reload()
  },

  reload: async () => {
    const auth = readAuth()
    if (!auth?.uid) {
      set({ ownerUID: '', questionTypes: [], selectedKey: '', status: 'idle' })
      return
    }
    const owner = auth.uid
    const previousOwner = get().ownerUID
    const request = ++reloadSequence
    set(
      previousOwner === owner
        ? { status: 'loading' }
        : { ownerUID: owner, questionTypes: [], selectedKey: '', status: 'loading' },
    )
    try {
      const questionTypes = visibleQuestionTypes(await questionTypeService.list())
      if (request !== reloadSequence || (readAuth()?.uid ?? '') !== owner) {
        return
      }
      set((state) => ({
        ownerUID: owner,
        questionTypes,
        status: 'ready',
        // A reload keeps the current choice as long as the backend still returns it, otherwise the first row wins.
        selectedKey:
          previousOwner === owner && questionTypes.some((questionType) => questionType.key === state.selectedKey)
            ? state.selectedKey
            : (questionTypes[0]?.key ?? ''),
      }))
    } catch {
      if (request !== reloadSequence) {
        return
      }
      // A failed read keeps whatever the interface already shows for the same owner: an empty switcher would be worse
      // than a stale one. A new owner starts empty instead of inheriting the previous account's rows.
      set({ status: 'failed' })
    }
  },

  create: async (input) => {
    const created = await questionTypeService.create(input)
    set((state) => ({
      questionTypes: [...state.questionTypes, created],
      status: 'ready',
      // The new row becomes current: adding it is the intent the dialog just carried out, so the switcher and the
      // inset move to it instead of leaving the user to hunt for it in the list.
      selectedKey: created.key,
    }))
  },

  update: async (key, input) => {
    const updated = await questionTypeService.update(key, input)
    set((state) => ({
      // The row is found by the key it had: an edit may rename it, and looking it up by the new key would leave the
      // old row in place.
      questionTypes: state.questionTypes.map((questionType) => (questionType.key === key ? updated : questionType)),
      // A rename takes the selection with it, since the selection is stored under the key.
      selectedKey: state.selectedKey === key ? updated.key : state.selectedKey,
    }))
  },

  remove: async (key) => {
    await questionTypeService.remove(key)
    set((state) => {
      const questionTypes = state.questionTypes.filter((questionType) => questionType.key !== key)
      return {
        questionTypes,
        // The removed row takes the selection with it: the first survivor takes over, and the last delete leaves
        // nothing selected, exactly like an account that never added a question type.
        selectedKey:
          state.selectedKey === key ? (questionTypes[0]?.key ?? '') : state.selectedKey,
      }
    })
  },

  select: (key) => {
    if (!get().questionTypes.some((questionType) => questionType.key === key)) {
      return
    }
    set({ selectedKey: key })
  },
}))

import { create } from 'zustand'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import { loadQuestionBanks } from '@/mocks'

type QuestionBankStore = {
  banks: QuestionBank[]
  /** selectedKey is the bank the canvas follows; an empty shelf leaves it blank. */
  selectedKey: string
  /** select switches the open bank. An unknown key is ignored. */
  select: (key: string) => void
  /** updateConfig writes the program side controls of one bank; the bank's own files never hold them. */
  updateConfig: (key: string, patch: Partial<QuestionBank['config']>) => void
  /** togglePin pins a bank or releases it. The timestamp is what later orders the list. */
  togglePin: (key: string) => void
  /** remove drops one bank and hands the selection to the first survivor. */
  remove: (key: string) => void
  /** reload re-reads the shelf, keeping the current choice when it is still there. */
  reload: () => void
}

// The shelf is read once at module scope so the initial render already holds the list: there is no server to wait
// for at this stage, and an empty build still lands on the empty state rather than a spinner.
const initialBanks = loadQuestionBanks()

// selectionAfter keeps the choice stable across a list change: the current key wins while it survives, otherwise
// the first row takes over, and an empty shelf leaves nothing selected.
function selectionAfter(banks: QuestionBank[], current: string): string {
  return banks.some((bank) => bank.key === current) ? current : (banks[0]?.key ?? '')
}

// useQuestionBankStore owns the shelf and which bank the canvas shows. It lives outside the page because the
// selection outlives a route change, the same way the question type choice does.
export const useQuestionBankStore = create<QuestionBankStore>((set, get) => ({
  banks: initialBanks,
  selectedKey: initialBanks[0]?.key ?? '',

  select: (key) => {
    if (!get().banks.some((bank) => bank.key === key)) {
      return
    }
    set({ selectedKey: key })
  },

  updateConfig: (key, patch) => {
    set((state) => ({
      banks: state.banks.map((bank) =>
        bank.key === key ? { ...bank, config: { ...bank.config, ...patch } } : bank,
      ),
    }))
  },

  togglePin: (key) => {
    set((state) => ({
      banks: state.banks.map((bank) =>
        bank.key === key
          ? { ...bank, pinnedAt: bank.pinnedAt ? undefined : Date.now() }
          : bank,
      ),
    }))
  },

  remove: (key) => {
    set((state) => {
      const banks = state.banks.filter((bank) => bank.key !== key)
      return { banks, selectedKey: selectionAfter(banks, state.selectedKey) }
    })
  },

  reload: () => {
    const banks = loadQuestionBanks()
    set((state) => ({ banks, selectedKey: selectionAfter(banks, state.selectedKey) }))
  },
}))

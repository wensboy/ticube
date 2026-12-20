import { create } from 'zustand'
import { registerSourceQuestions } from '@/features/board/libs/questionSource'
import type { BoardQuestion } from '@/features/board/models/question'
import { loadQuestionBankView, toBankConfig } from '@/features/question-bank/libs/importer'
import type {
  BankConfig,
  BankVerifyStatus,
  QuestionBank,
} from '@/features/question-bank/models/bank'
import { questionBankService } from '@/services/biz/questionbank'

type QuestionBankStore = {
  banks: QuestionBank[]
  /** selectedKey is the bank the canvas follows; an empty shelf leaves it blank. */
  selectedKey: string
  /** loading is true while the shelf is being read from the backend. */
  loading: boolean
  /** error is the reason the last shelf operation failed, empty when it succeeded. */
  error: string
  /** select switches the open bank. An unknown key is ignored. */
  select: (key: string) => void
  /** updateConfig writes the program side controls of one bank; the bank's own files never hold them. */
  updateConfig: (key: string, patch: Partial<QuestionBank['config']>) => void
  /** togglePin pins a bank or releases it in the backend index. */
  togglePin: (key: string) => Promise<void>
  /** syncBank re-reads one bank from disk and records the sync outcome. */
  syncBank: (key: string) => Promise<void>
  /** verifyBank checks one bank against the rules and records the verify outcome. */
  verifyBank: (key: string) => Promise<void>
  /** remove drops one bank and hands the selection to the first survivor. */
  remove: (key: string) => Promise<void>
  /** reload re-reads the shelf, keeping the current choice when it is still there. */
  reload: () => Promise<void>
}

// selectionAfter keeps the choice stable across a list change: the current key wins while it survives, otherwise
// the first row takes over, and an empty shelf leaves nothing selected.
function selectionAfter(banks: QuestionBank[], current: string): string {
  return banks.some((bank) => bank.key === current) ? current : (banks[0]?.key ?? '')
}

// verifyStatusOf narrows the status string the verify result carries onto the model union.
function verifyStatusOf(value: string): BankVerifyStatus {
  return value === 'ok' || value === 'partial' ? value : 'failed'
}

// registerLoadedQuestions puts the source questions into the board registry, so the board can open an imported bank
// without a second request.
function registerLoadedQuestions(questions: Record<string, BoardQuestion[]>): void {
  for (const [sourceKey, sourceQuestions] of Object.entries(questions)) {
    registerSourceQuestions(sourceKey, sourceQuestions)
  }
}

// loadShelf reads every live bank with its sources, chunks and config, and registers its questions for the board.
async function loadShelf(): Promise<QuestionBank[]> {
  const metas = await questionBankService.listBanks()
  const loaded = await Promise.all(metas.map((meta) => loadQuestionBankView(meta)))
  for (const view of loaded) {
    registerLoadedQuestions(view.questions)
  }
  return loaded.map((view) => view.bank)
}

// useQuestionBankStore owns the shelf and which bank the canvas shows. It lives outside the page because the
// selection outlives a route change, the same way the question type choice does.
export const useQuestionBankStore = create<QuestionBankStore>((set, get) => ({
  banks: [],
  selectedKey: '',
  loading: false,
  error: '',

  select: (key) => {
    if (!get().banks.some((bank) => bank.key === key)) {
      return
    }
    set({ selectedKey: key })
  },

  updateConfig: (key, patch) => {
    const bank = get().banks.find((entry) => entry.key === key)
    if (!bank) {
      return
    }
    const previous = bank.config
    const next: BankConfig = { ...previous, ...patch }
    set((state) => ({
      banks: state.banks.map((entry) =>
        entry.key === key ? { ...entry, config: next } : entry,
      ),
    }))

    void questionBankService
      .updateBankConfig({
        bankKey: key,
        verifier: next.verifier,
        updateMode: next.updateMode,
        updateEndpoint: next.updateEndpoint,
        updateInterval: next.updateInterval,
      })
      .then((saved) => {
        set((state) => ({
          banks: state.banks.map((entry) =>
            entry.key === key
              ? { ...entry, config: toBankConfig(saved, entry.config.exportPath) }
              : entry,
          ),
        }))
      })
      .catch(() => {
        set((state) => ({
          banks: state.banks.map((entry) =>
            entry.key === key ? { ...entry, config: previous } : entry,
          ),
          error: 'question bank config update failed',
        }))
      })
  },

  togglePin: async (key) => {
    const bank = get().banks.find((entry) => entry.key === key)
    if (!bank) {
      return
    }
    try {
      const meta = await questionBankService.updateBankPin(key, !bank.pinnedAt)
      set((state) => ({
        banks: state.banks.map((entry) =>
          entry.key === key
            ? { ...entry, pinnedAt: meta.pin ? Date.now() : undefined }
            : entry,
        ),
        error: '',
      }))
    } catch (failure) {
      set({ error: failure instanceof Error ? failure.message : String(failure) })
    }
  },

  syncBank: async (key) => {
    try {
      const meta = await questionBankService.syncBank(key)
      const view = await loadQuestionBankView(meta)
      registerLoadedQuestions(view.questions)
      set((state) => ({
        banks: state.banks.map((entry) => (entry.key === key ? view.bank : entry)),
        error: '',
      }))
    } catch (failure) {
      set({ error: failure instanceof Error ? failure.message : String(failure) })
    }
  },

  verifyBank: async (key) => {
    try {
      const result = await questionBankService.verifyBank(key)
      set((state) => ({
        banks: state.banks.map((entry) =>
          entry.key === key
            ? { ...entry, verifyStatus: verifyStatusOf(result.status) }
            : entry,
        ),
        error: '',
      }))
    } catch (failure) {
      set({ error: failure instanceof Error ? failure.message : String(failure) })
    }
  },

  remove: async (key) => {
    try {
      await questionBankService.deleteBank(key)
      set((state) => {
        const banks = state.banks.filter((entry) => entry.key !== key)
        return { banks, selectedKey: selectionAfter(banks, state.selectedKey), error: '' }
      })
    } catch (failure) {
      set({ error: failure instanceof Error ? failure.message : String(failure) })
    }
  },

  reload: async () => {
    if (get().loading) {
      return
    }
    set({ loading: true, error: '' })
    try {
      const banks = await loadShelf()
      set((state) => ({
        banks,
        selectedKey: selectionAfter(banks, state.selectedKey),
        loading: false,
      }))
    } catch (failure) {
      set({
        loading: false,
        error: failure instanceof Error ? failure.message : String(failure),
      })
    }
  },
}))


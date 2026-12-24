import { create } from 'zustand'
import { registerSourceQuestions } from '@/features/board/libs/questionSource'
import { loadQuestionBankView } from '@/features/question-bank/libs/importer'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { questionBankService } from '@/services/biz/questionbank'

/**
 * The import flow, as one store.
 *
 * Reading a bank is a backend call - a window has no file system - and what comes back has to land in two places: the
 * shelf the bank page lists, and the question registry the board reads. Both writes happen here, so a caller only has
 * to ask for an import and look at the status.
 */
type ImportedBankStore = {
  /** pending is true while a read is in flight; the dialog disables its confirm on it. */
  pending: boolean
  /** error is the message of the last failed import, empty when the last one worked. */
  error: string
  /** importBank reads a bank directory and adds it to the shelf. Pin decides whether the shelf pins it. */
  importBank: (path: string, pin: boolean) => Promise<boolean>
  /** clearError forgets the last failure, which the dialog does when it opens. */
  clearError: () => void
}

export const useImportedBankStore = create<ImportedBankStore>((set) => ({
  pending: false,
  error: '',

  importBank: async (path, pin) => {
    set({ pending: true, error: '' })
    try {
      // An import replaces a bank of the same key, which is what the shelf has always done when a directory is read
      // again; the pin switch decides the column value the backend writes.
      const meta = await questionBankService.importBank({ path, pin, replace: true })
      const view = await loadQuestionBankView(meta)
      for (const [sourceKey, sourceQuestions] of Object.entries(view.questions)) {
        registerSourceQuestions(view.bank.key, sourceKey, sourceQuestions)
      }

      // The shelf takes the bank and opens it: importing is the act of wanting to look at it.
      useQuestionBankStore.setState((state) => ({
        banks: [...state.banks.filter((entry) => entry.key !== view.bank.key), view.bank],
        selectedKey: view.bank.key,
        error: '',
      }))
      set({ pending: false })
      return true
    } catch (error) {
      // The backend answers with the reason it could not read the directory; the dialog prints it as it came.
      const message = error instanceof Error ? error.message : String(error)
      set({ pending: false, error: message })
      return false
    }
  },

  clearError: () => set({ error: '' }),
}))

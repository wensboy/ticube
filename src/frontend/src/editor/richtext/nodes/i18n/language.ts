import { create } from 'zustand'
import { useLocale } from '@/locales'

/**
 * DocumentLanguageScope names the panel a translated paragraph is read in.
 *
 * Each panel is its own reading context: the reference material may be read in one language while the answer is read
 * in another, so the choice is per panel rather than one setting for the board.
 */
export type DocumentLanguageScope = 'preceding' | 'question' | 'answer' | 'following'

/**
 * The language each panel reads its documents in.
 *
 * It is deliberately not the application locale. The application language decides the words of the interface; a
 * document decides the words of its own text, and a reader may well want one of each. An unset panel follows the
 * application locale, which is the sane default.
 */
type DocumentLanguageStore = {
  langs: Partial<Record<DocumentLanguageScope, string>>
  setLang: (scope: DocumentLanguageScope, lang: string) => void
}

export const useDocumentLanguage = create<DocumentLanguageStore>((set) => ({
  langs: {},
  setLang: (scope, lang) =>
    set((current) => ({ langs: { ...current.langs, [scope]: lang } })),
}))

/** useDocumentLang answers the language one panel reads its documents in. */
export function useDocumentLang(scope: DocumentLanguageScope): string {
  const chosen = useDocumentLanguage((state) => state.langs[scope])
  const locale = useLocale()
  return chosen || locale
}

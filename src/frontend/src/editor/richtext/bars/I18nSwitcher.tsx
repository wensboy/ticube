import { LanguagesIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  useDocumentLang,
  useDocumentLanguage,
  type DocumentLanguageScope,
} from '@/editor/richtext/nodes/i18n/language'
import { dictionaries } from '@/locales'

/** languageNames are the languages a document may be written in, named the way a reader expects to see them. */
const languageNames: Record<string, string> = {
  'en-US': 'English',
  'zh-CN': '中文',
}

/**
 * I18nSwitcher chooses the language one panel reads its documents in.
 *
 * It sits in the panel header rather than in the application settings: the setting decides the words of the interface,
 * while this decides the words of a document, and the two are allowed to disagree - a reader may work in Chinese and
 * read the reference material in English.
 */
export function I18nSwitcher({ scope }: { scope: DocumentLanguageScope }) {
  const active = useDocumentLang(scope)
  const setLang = useDocumentLanguage((state) => state.setLang)
  const available = Object.keys(dictionaries)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={languageNames[active] ?? active}
            className="text-muted-foreground"
          />
        }
      >
        <LanguagesIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuRadioGroup value={active} onValueChange={(next) => {
          if (typeof next === 'string' && next) {
            setLang(scope, next)
          }
        }}>
          {available.map((locale) => (
            <DropdownMenuRadioItem key={locale} value={locale}>
              {languageNames[locale] ?? locale}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

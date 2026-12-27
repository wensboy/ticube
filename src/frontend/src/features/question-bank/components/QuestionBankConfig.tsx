import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { SettingRenderer } from '@/features/settings/components/setting/SettingRenderer'
import { buildGroups, setAt, type SettingValue } from '@/features/settings/models/schema'
import { loadQuestionBankConfig, saveQuestionBankConfigGroup } from '@/features/question-bank/libs/config'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import type {
  QuestionBankConfigDocument,
  QuestionBankConfigGroup,
} from '@/features/question-bank/models/config'
import { useLocale, useText } from '@/locales'

function ConfigGroupItem({ title, children }: { title: string; children: ReactNode }) {
  const text = useText()
  const messages = text.questionBank
  const [open, setOpen] = useState(true)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="grid grid-cols-2 items-center gap-2 px-3 py-1.5">
        <h2 className="min-w-0 truncate text-xs font-medium text-muted-foreground">{title}</h2>
        <div className="flex justify-end">
          <CollapsibleTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={open ? messages.sourceCollapse : messages.sourceExpand}
              />
            }
          >
            {open ? <ChevronUpIcon /> : <ChevronDownIcon />}
          </CollapsibleTrigger>
        </div>
      </div>
      <CollapsibleContent keepMounted={false}>
        <div className="flex flex-col gap-1 px-2 pb-2">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

// QuestionBankConfig edits the program side configuration groups of a bank. Each group is a collapsible section whose
// fields are drawn from the schema the backend returns, using the same field model as the settings page.
export function QuestionBankConfig({ bank }: { bank: QuestionBank }) {
  const locale = useLocale()
  const [config, setConfig] = useState<QuestionBankConfigDocument | null>(null)
  const saveVersion = useRef(0)

  useEffect(() => {
    let cancelled = false
    saveVersion.current += 1
    setConfig(null)
    void loadQuestionBankConfig(bank.key)
      .then((loaded) => {
        if (!cancelled) {
          setConfig(loaded)
        }
      })
      .catch(() => {
        // A failed read leaves the tab empty until the backend answers.
      })
    return () => {
      cancelled = true
    }
  }, [bank.key])

  const groups = useMemo(() => {
    if (!config) {
      return []
    }
    return buildGroups(
      config.schema,
      config.values,
      config.defaults,
      new Set<string>(),
      [],
      locale,
      false,
    )
  }, [config, locale])

  const changeField = (groupKey: string, path: string, value: SettingValue) => {
    if (!config) {
      return
    }
    const previous = config
    const nextValues = setAt(config.values, path, value) as Record<string, QuestionBankConfigGroup>
    setConfig({ ...config, values: nextValues })
    const version = ++saveVersion.current
    void saveQuestionBankConfigGroup(bank.key, groupKey, nextValues[groupKey] ?? {})
      .then((saved) => {
        if (version === saveVersion.current) {
          setConfig(saved)
        }
      })
      .catch(() => {
        if (version === saveVersion.current) {
          setConfig(previous)
        }
      })
  }

  return (
    <div className="divide-y">
      {groups.map((group) => (
        <ConfigGroupItem key={group.key} title={group.title}>
          {group.fields.map((field) => (
            <SettingRenderer
              key={field.path}
              field={field}
              onChange={(value) => changeField(group.key, field.path, value)}
            />
          ))}
        </ConfigGroupItem>
      ))}
    </div>
  )
}

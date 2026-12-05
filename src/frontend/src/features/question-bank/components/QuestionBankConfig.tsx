import { useState } from 'react'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { BankVerifier, QuestionBank } from '@/features/question-bank/models/bank'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { useText } from '@/locales'

// verifiers and updateModes are the choices the backend accepts for the two enums.
const verifiers: BankVerifier[] = ['strict', 'lenient', 'none']
const updateModes = ['manual', 'pull', 'push'] as const

// QuestionBankConfig edits the controls the program keeps for a bank. They are deliberately not part of the
// manifest: the bank stays a directory of files, and these are how this application manages it.
export function QuestionBankConfig({ bank }: { bank: QuestionBank }) {
  const text = useText()
  const messages = text.questionBank
  const updateConfig = useQuestionBankStore((state) => state.updateConfig)
  const [exportPath, setExportPath] = useState(bank.config.exportPath)
  const [endpoint, setEndpoint] = useState(bank.config.updateEndpoint)
  const [interval, setInterval] = useState(String(bank.config.updateInterval))

  const verifierLabels: Record<BankVerifier, string> = {
    strict: messages.configVerifierStrict,
    lenient: messages.configVerifierLenient,
    none: messages.configVerifierNone,
  }

  const updateModeLabels: Record<(typeof updateModes)[number], string> = {
    manual: messages.configUpdateModeManual,
    pull: messages.configUpdateModePull,
    push: messages.configUpdateModePush,
  }

  // Text fields commit on blur: the draft stays local while typing, so a half written path never reaches the store.
  const commitExportPath = () => {
    const next = exportPath.trim()
    setExportPath(next)
    if (next !== bank.config.exportPath) {
      updateConfig(bank.key, { exportPath: next })
    }
  }

  const commitEndpoint = () => {
    const next = endpoint.trim()
    setEndpoint(next)
    if (next !== bank.config.updateEndpoint) {
      updateConfig(bank.key, { updateEndpoint: next })
    }
  }

  const commitInterval = () => {
    const next = Number(interval)
    const minutes =
      Number.isFinite(next) && next >= 0 ? Math.floor(next) : bank.config.updateInterval
    setInterval(String(minutes))
    if (minutes !== bank.config.updateInterval) {
      updateConfig(bank.key, { updateInterval: minutes })
    }
  }

  return (
    <div className="divide-y">
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="config-export-path">{messages.configExportPathLabel}</FieldLabel>
        <Input
          id="config-export-path"
          value={exportPath}
          onChange={(event) => setExportPath(event.target.value)}
          onBlur={commitExportPath}
        />
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="config-verifier">{messages.configVerifierLabel}</FieldLabel>
        <Select
          value={bank.config.verifier}
          onValueChange={(next) => {
            if (typeof next === 'string') {
              updateConfig(bank.key, { verifier: next as BankVerifier })
            }
          }}
        >
          <SelectTrigger id="config-verifier" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {verifiers.map((value) => (
                <SelectItem key={value} value={value}>
                  {verifierLabels[value]}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="config-update-mode">{messages.configUpdateModeLabel}</FieldLabel>
        <Select
          value={bank.config.updateMode}
          onValueChange={(next) => {
            if (typeof next === 'string') {
              updateConfig(bank.key, { updateMode: next as (typeof updateModes)[number] })
            }
          }}
        >
          <SelectTrigger id="config-update-mode" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {updateModes.map((value) => (
                <SelectItem key={value} value={value}>
                  {updateModeLabels[value]}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="config-endpoint">{messages.configUpdateEndpointLabel}</FieldLabel>
        <Input
          id="config-endpoint"
          value={endpoint}
          onChange={(event) => setEndpoint(event.target.value)}
          onBlur={commitEndpoint}
        />
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="config-interval">{messages.configUpdateIntervalLabel}</FieldLabel>
        <Input
          id="config-interval"
          inputMode="numeric"
          value={interval}
          onChange={(event) => setInterval(event.target.value)}
          onBlur={commitInterval}
          className="w-24"
        />
      </Field>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupButton } from '@/components/ui/input-group'
import { FolderOpenIcon } from 'lucide-react'
import { alertService } from '@/features/alerts/libs/alert'
import { MiddleEllipsis } from '@/components/middle-ellipsis'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { componentService } from '@/services/component'
import { questionBankService } from '@/services/biz/questionbank'
import { useQuestionBankStore } from '@/features/question-bank/stores/useQuestionBankStore'
import { useText } from '@/locales'

// exportItems are the payloads an export can carry. The list is meant to grow, so the checkbox group is driven by
// keys rather than one fixed pair.
const exportItems = ['minimal', 'analyses'] as const

type QuestionBankExportDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** defaultBankKey seeds the target select with the bank that is open behind the dialog. */
  defaultBankKey: string
}

// QuestionBankExportDialog writes one bank out. It picks the bank, what to include, the archive format, the name it
// lands under and the directory it lands in.
export function QuestionBankExportDialog({
  open,
  onOpenChange,
  defaultBankKey,
}: QuestionBankExportDialogProps) {
  const text = useText()
  const messages = text.questionBank
  const banks = useQuestionBankStore((state) => state.banks)
  const [bankKey, setBankKey] = useState(defaultBankKey)
  const [included, setIncluded] = useState<string[]>(['minimal'])
  const [formats, setFormats] = useState<string[]>([])
  const [format, setFormat] = useState('')
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  // The target directory is chosen by the backend's own chooser: a browser picker only ever answers a stand in for the
  // path, and the export writes to the directory itself.
  const choosePath = async () => {
    const chosen = await componentService.pickDirectory()
    if (chosen) {
      setPath(chosen)
    }
  }

  const itemLabels: Record<(typeof exportItems)[number], { label: string; hint: string }> = {
    minimal: { label: messages.exportItemMinimal, hint: messages.exportItemMinimalHint },
    analyses: { label: messages.exportItemAnalyses, hint: messages.exportItemAnalysesHint },
  }

  // The dialog stays mounted while closed, so the reset happens on the opening edge: the target returns to the bank
  // behind the dialog, the formats and the directory come from the service configuration the dialog echoes, and every
  // other control returns to its default.
  useEffect(() => {
    if (!open) {
      return
    }
    setBankKey(defaultBankKey || banks[0]?.key || '')
    setIncluded(['minimal'])
    setName('')
    setError('')

    let cancelled = false
    questionBankService
      .exportConfig()
      .then((config) => {
        if (cancelled) {
          return
        }
        setFormats(config.format.available)
        setFormat(config.format.default)
        setPath(config.dir)
      })
      .catch((failure: unknown) => {
        if (cancelled) {
          return
        }
        setFormats([])
        setFormat('')
        setPath('')
        setError(failure instanceof Error ? failure.message : String(failure))
      })
    return () => {
      cancelled = true
    }
  }, [open, defaultBankKey])

  const toggleItem = (key: string, checked: boolean) => {
    setIncluded((current) =>
      checked ? [...current, key] : current.filter((entry) => entry !== key),
    )
  }

  const submit = async () => {
    if (!bankKey || !name.trim() || !path.trim() || !format) {
      alertService.warn(text.common.alerts.invalidForm.title, text.common.alerts.invalidForm.content)
      return
    }
    setPending(true)
    setError('')
    try {
      await questionBankService.exportBank({ bankKey, path, name, format })
      alertService.success(messages.alerts.exportSuccess.title, messages.alerts.exportSuccess.content)
      setPending(false)
      onOpenChange(false)
    } catch (failure) {
      // The backend answers with the reason it could not write; the dialog prints it as it came.
      setError(failure instanceof Error ? failure.message : String(failure))
      alertService.fail(messages.alerts.exportFailed.title, messages.alerts.exportFailed.content)
      setPending(false)
    }
  }

  // A stray click outside must not throw the draft away: the dialog only leaves through its own buttons.
  return (
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{messages.exportTitle}</DialogTitle>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="export-bank">{messages.exportBankLabel}</FieldLabel>
            {/* items maps each key to its label, which is what lets the trigger print the bank's name before the
                popup has ever opened; without it the closed control can only show the raw key. */}
            <Select
              value={bankKey}
              items={banks.map((bank) => ({ value: bank.key, label: bank.name }))}
              onValueChange={(next) => {
                if (typeof next === 'string') {
                  setBankKey(next)
                }
              }}
            >
              <SelectTrigger id="export-bank" className="w-full min-w-0">
                {/* The label is drawn here rather than by the default Value: that box is a flex container, and
                    text-overflow cannot reach text that lives in one - it only ellipsises the inline content of a
                    block container, so the string needs a box of its own. */}
                <SelectValue>
                  {(value) => (
                    <span className="min-w-0 flex-1 truncate">
                      {banks.find((bank) => bank.key === value)?.name ?? ''}
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent
                alignItemWithTrigger={false}
                className="max-h-60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <SelectGroup>
                  {banks.map((bank) => (
                    // The item's text sits in an inner flex div. min-w-0 lets that div be narrower than its text,
                    // and the span carries the ellipsis because a flex container itself cannot show one.
                    <SelectItem
                      key={bank.key}
                      value={bank.key}
                      className="[&>div]:min-w-0"
                    >
                      <span className="min-w-0 flex-1 truncate">{bank.name}</span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldTitle>{messages.exportOptionsLabel}</FieldTitle>
            <FieldGroup>
              {exportItems.map((item) => (
                <Field key={item} orientation="horizontal">
                  <Checkbox
                    id={`export-item-${item}`}
                    checked={included.includes(item)}
                    onCheckedChange={(checked) => toggleItem(item, checked === true)}
                  />
                  <FieldContent>
                    <FieldLabel htmlFor={`export-item-${item}`}>
                      {itemLabels[item].label}
                    </FieldLabel>
                    <FieldDescription>{itemLabels[item].hint}</FieldDescription>
                  </FieldContent>
                </Field>
              ))}
            </FieldGroup>
          </Field>
          <Field>
            <FieldLabel htmlFor="export-format">{messages.exportFormatLabel}</FieldLabel>
            <Select
              value={format}
              onValueChange={(next) => {
                if (typeof next === 'string') {
                  setFormat(next)
                }
              }}
            >
              <SelectTrigger id="export-format" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {formats.map((value) => (
                    <SelectItem key={value} value={value}>
                      {value}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="export-name">{messages.exportNameLabel}</FieldLabel>
            <Input
              id="export-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="export-path">{messages.pathLabel}</FieldLabel>
            <InputGroup>
              {/* Same shape as the import field: the row is the field, and the button in the addon fills it. */}
              <InputGroupAddon align="inline-start">
                <InputGroupButton
                  size="icon-xs"
                  aria-label={messages.pathChoose}
                  onClick={() => void choosePath()}
                >
                  <FolderOpenIcon />
                </InputGroupButton>
              </InputGroupAddon>
              <div
                id="export-path"
                data-slot="input-group-control"
                aria-invalid={Boolean(error)}
                className="flex h-full min-w-0 flex-1 items-center pl-1.5 pr-2.5 text-base md:text-sm"
              >
                {path ? (
                  <MiddleEllipsis text={path} />
                ) : (
                  <span className="truncate text-muted-foreground">{messages.exportPathHint}</span>
                )}
              </div>
            </InputGroup>
            {error ? <FieldDescription>{error}</FieldDescription> : null}
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {text.common.action.cancel}
          </Button>
          <Button onClick={() => void submit()} disabled={pending}>
            {text.common.action.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

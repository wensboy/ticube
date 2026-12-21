"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import * as React from "react"
import { useForm, useWatch } from "react-hook-form"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { FileIcon } from "lucide-react"
import { alertService } from "@/features/alerts/libs/alert"
import { readShortcut } from "@/features/dashboard/libs/shortcut"
import {
  buildCreateQuestionTypeSchema,
  maxNameLength,
  type CreateQuestionTypeValues,
} from "@/features/dashboard/models/questiontype"
import { useQuestionTypeStore } from "@/features/dashboard/stores/useQuestionTypeStore"
import { useText } from "@/locales"
import { componentService } from "@/services/component"
import type { QuestionTypeDto } from "@/services/biz/questiontype"

const emptyValues: CreateQuestionTypeValues = {
  key: "",
  name: "",
  description: "",
  shortcut: "",
  icon: "",
}

// fieldsInOrder lists the controls the way the dialog stacks them, so "the first missing field" means the one the
// eye reaches first rather than whichever key the schema happens to hold first.
const fieldsInOrder: Array<keyof CreateQuestionTypeValues> = ["icon", "key", "name", "description", "shortcut"]

// toValues seeds the form from an existing row. The key is part of the form: it is the name a bank's source questionType is
// matched against, so it is editable here like the other fields.
function toValues(questionType: QuestionTypeDto): CreateQuestionTypeValues {
  return {
    key: questionType.key,
    name: questionType.name,
    description: questionType.description,
    shortcut: questionType.shortcut,
    icon: questionType.icon,
  }
}

// QuestionTypeFormDialog collects the fields a question type owns and hands them to the store. One dialog serves both
// add and update because the fields are the same; only the title and the write it performs differ. It is controlled
// from outside so the menu that opened it can close first.
export function QuestionTypeFormDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** editing is the row under change, or null when the dialog is adding a new one. */
  editing: QuestionTypeDto | null
}) {
  const text = useText()
  const messages = text.dashboard.questionType
  const create = useQuestionTypeStore((state) => state.create)
  const update = useQuestionTypeStore((state) => state.update)
  const questionTypes = useQuestionTypeStore((state) => state.questionTypes)
  // The keys already in use, minus the row under edit: an edit that keeps its own key must not be told it is taken.
  const takenKeys = React.useMemo(
    () => questionTypes.filter((questionType) => questionType.key !== editing?.key).map((questionType) => questionType.key),
    [questionTypes, editing],
  )
  const schema = React.useMemo(
    () => buildCreateQuestionTypeSchema(messages, takenKeys),
    [messages, takenKeys],
  )
  const [iconFileName, setIconFileName] = React.useState("")

  const { register, control, handleSubmit, reset, setValue, setError, clearErrors, setFocus, formState } =
    useForm<CreateQuestionTypeValues>({
      resolver: zodResolver(schema),
      defaultValues: emptyValues,
      mode: "onSubmit",
    })

  // The counter reads the live value, so the cap shows while typing instead of after a rejected submit.
  const nameLength = useWatch({ control, name: "name" })?.length ?? 0

  // The dialog stays mounted while closed, so the form is reloaded on the open edge only: the target may have
  // changed, and a cancelled draft must not greet the next attempt. The file input keeps its value outside the form
  // state, so it is cleared by hand.
  const wasOpen = React.useRef(false)
  React.useEffect(() => {
    if (open && !wasOpen.current) {
      reset(editing ? toValues(editing) : emptyValues)
      setIconFileName("")
    }
    wasOpen.current = open
  }, [open, editing, reset])

  // The shortcut is read, never typed: only a chord that opens with a functional key and closes with a printable one
  // fills the field, which is what readShortcut enforces.
  const handleShortcutKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const shortcut = readShortcut(event)
    if (!shortcut) {
      return
    }
    // The chord belongs to the field now: without this the browser would still act on it, switching tabs on its own
    // number shortcut for instance, before the value ever lands.
    event.preventDefault()
    // Validating here would run the whole schema and flag the still empty name before the user ever saw it, so the
    // chord only writes the value: the reader already bounds the label, and submit validates the rest.
    setValue("shortcut", shortcut)
  }

  // The icon is chosen through the backend's own chooser: a browser file input hands the page a stand in for the
  // path, and the icon is stored as the data URL the backend reads out of the file.
  const chooseIcon = async () => {
    try {
      const file = await componentService.pickFile({ extensions: ["svg"] })
      // A dismissed chooser leaves the field as it was.
      if (!file) {
        return
      }
      setIconFileName(file.name)
      setValue("icon", file.dataUrl)
      clearErrors("icon")
    } catch {
      setValue("icon", "")
      setIconFileName("")
      setError("icon", { message: messages.errors.iconFormat })
    }
  }

  const submit = handleSubmit(
    async (values) => {
      try {
        if (editing) {
          await update(editing.key, values)
          alertService.success(
            messages.alerts.updateSuccess.title,
            messages.alerts.updateSuccess.content,
          )
        } else {
          await create(values)
          alertService.success(
            messages.alerts.createSuccess.title,
            messages.alerts.createSuccess.content,
          )
        }
        onOpenChange(false)
      } catch {
        // A failed write keeps the dialog open: the fields hold the only copy of what was typed, and closing would
        // throw the draft away before the backend that rejected it can be retried.
        alertService.fail(messages.alerts.saveFailed.title, messages.alerts.saveFailed.content)
      }
    },
    (errors) => {
      alertService.warn(text.common.alerts.invalidForm.title, text.common.alerts.invalidForm.content)
      // Confirming with a required field blank moves the caret to the first one the dialog stacks, instead of
      // leaving the user to hunt for the red label further down.
      const firstInvalid = fieldsInOrder.find((field) => errors[field])
      if (firstInvalid) {
        setFocus(firstInvalid)
      }
    },
  )

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {editing ? messages.update : messages.createTitle}
          </AlertDialogTitle>
        </AlertDialogHeader>
        <form onSubmit={submit}>
          <FieldGroup>
            <Field data-invalid={Boolean(formState.errors.icon)}>
              <FieldLabel htmlFor="questionType-icon">{messages.iconLabel}</FieldLabel>
              {/* Same shape as the question bank path field: the control sits in the addon, the row is the field, and
                  the chosen name is what the field prints. */}
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label={messages.iconChoose}
                    onClick={() => void chooseIcon()}
                  >
                    <FileIcon />
                  </InputGroupButton>
                </InputGroupAddon>
                <InputGroupInput
                  id="questionType-icon"
                  value={iconFileName}
                  readOnly
                  placeholder={messages.iconPlaceholder}
                  aria-invalid={Boolean(formState.errors.icon)}
                />
              </InputGroup>
              <FieldDescription>{messages.iconHint}</FieldDescription>
              <FieldError errors={[formState.errors.icon]} />
            </Field>
            <Field data-invalid={Boolean(formState.errors.key)}>
              <FieldLabel htmlFor="questionType-key" className="gap-1">
                {messages.keyLabel}
                <span aria-hidden="true" className="text-destructive">
                  {text.common.requiredMark}
                </span>
              </FieldLabel>
              {/* The key is what a bank's source questionType is matched against, so it is written the way the bank writes
                  it - single.choice - and carries no length cap: it is a name, not a label. */}
              <Input
                id="questionType-key"
                aria-required="true"
                aria-invalid={Boolean(formState.errors.key)}
                {...register("key")}
              />
              <FieldError errors={[formState.errors.key]} />
            </Field>
            <Field data-invalid={Boolean(formState.errors.name)}>
              <FieldLabel htmlFor="questionType-name" className="gap-1">
                {messages.nameLabel}
                <span aria-hidden="true" className="text-destructive">
                  {text.common.requiredMark}
                </span>
              </FieldLabel>
              {/* maxLength keeps the value at the cap: an extra keystroke is dropped rather than accepted and then
                  flagged, so the counter never has to show a number over the limit. */}
              <InputGroup>
                <InputGroupInput
                  id="questionType-name"
                  aria-required="true"
                  aria-invalid={Boolean(formState.errors.name)}
                  maxLength={maxNameLength}
                  {...register("name")}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>
                    {nameLength}/{maxNameLength}
                  </InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              <FieldError errors={[formState.errors.name]} />
            </Field>
            <Field data-invalid={Boolean(formState.errors.description)}>
              <FieldLabel htmlFor="questionType-description">{messages.descriptionLabel}</FieldLabel>
              <Input
                id="questionType-description"
                aria-invalid={Boolean(formState.errors.description)}
                {...register("description")}
              />
              <FieldError errors={[formState.errors.description]} />
            </Field>
            <Field data-invalid={Boolean(formState.errors.shortcut)}>
              <FieldLabel htmlFor="questionType-shortcut">{messages.shortcutLabel}</FieldLabel>
              <Input
                id="questionType-shortcut"
                readOnly
                aria-invalid={Boolean(formState.errors.shortcut)}
                onKeyDown={handleShortcutKeyDown}
                {...register("shortcut")}
              />
              <FieldDescription>{messages.shortcutHint}</FieldDescription>
              <FieldError errors={[formState.errors.shortcut]} />
            </Field>
          </FieldGroup>
        </form>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.common.action.cancel}</AlertDialogCancel>
          {/* Base UI's button always renders type="button", so the confirm action submits through the handler
              rather than through the form attribute. The form element still answers Enter inside a field. */}
          <AlertDialogAction onClick={() => void submit()}>
            {text.common.action.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

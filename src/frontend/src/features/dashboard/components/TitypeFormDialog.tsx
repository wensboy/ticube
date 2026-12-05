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
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { readShortcut } from "@/features/dashboard/libs/shortcut"
import {
  buildCreateTitypeSchema,
  maxNameLength,
  type CreateTitypeValues,
} from "@/features/dashboard/models/titype"
import { useTitypeStore } from "@/features/dashboard/stores/useTitypeStore"
import { useText } from "@/locales"
import type { TitypeDto } from "@/services/titype"

const emptyValues: CreateTitypeValues = { name: "", description: "", shortcut: "", icon: "" }

// fieldsInOrder lists the controls the way the dialog stacks them, so "the first missing field" means the one the
// eye reaches first rather than whichever key the schema happens to hold first.
const fieldsInOrder: Array<keyof CreateTitypeValues> = ["icon", "name", "description", "shortcut"]

// svgMimeType is what a browser reports for an .svg file. A platform that cannot map the extension sends an empty
// type, so the file name is checked as well.
const svgMimeType = "image/svg+xml"

// toValues seeds the form from an existing row, keeping the identity out: the key never changes under an edit.
function toValues(titype: TitypeDto): CreateTitypeValues {
  return {
    name: titype.name,
    description: titype.description,
    shortcut: titype.shortcut,
    icon: titype.icon,
  }
}

// TitypeFormDialog collects the fields a question type owns and hands them to the store. One dialog serves both
// add and update because the fields are the same; only the title and the write it performs differ. It is controlled
// from outside so the menu that opened it can close first.
export function TitypeFormDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** editing is the row under change, or null when the dialog is adding a new one. */
  editing: TitypeDto | null
}) {
  const text = useText()
  const messages = text.dashboard.titype
  const create = useTitypeStore((state) => state.create)
  const update = useTitypeStore((state) => state.update)
  const schema = React.useMemo(() => buildCreateTitypeSchema(messages), [messages])
  const iconInputRef = React.useRef<HTMLInputElement>(null)
  const [iconFileName, setIconFileName] = React.useState("")

  const { register, control, handleSubmit, reset, setValue, setError, clearErrors, setFocus, formState } =
    useForm<CreateTitypeValues>({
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
      if (iconInputRef.current) {
        iconInputRef.current.value = ""
      }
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

  const handleIconChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    setIconFileName(file?.name ?? "")
    if (!file) {
      setValue("icon", "")
      clearErrors("icon")
      return
    }
    if (file.type !== svgMimeType && !file.name.toLowerCase().endsWith(".svg")) {
      setValue("icon", "")
      setError("icon", { message: messages.errors.iconFormat })
      return
    }
    // A data URL survives the dialog: an object URL would have to be revoked, and the row outlives the picker.
    const reader = new FileReader()
    reader.onload = () => {
      setValue("icon", String(reader.result ?? ""))
      clearErrors("icon")
    }
    reader.readAsDataURL(file)
  }

  const submit = handleSubmit(
    async (values) => {
      try {
        if (editing) {
          await update(editing.key, values)
        } else {
          await create(values)
        }
        onOpenChange(false)
      } catch {
        // A failed write keeps the dialog open: the fields hold the only copy of what was typed, and closing would
        // throw the draft away before the backend that rejected it can be retried.
      }
    },
    (errors) => {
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
              <FieldLabel htmlFor="titype-icon">{messages.iconLabel}</FieldLabel>
              {/* The native control prints its own "Choose File" plus the file name, and neither can be replaced by
                  an attribute. Hiding both leaves the row to the addons: the wording on the left, the picked name on
                  the right, and a click anywhere in between still opens the picker. */}
              <InputGroup
                className="cursor-pointer"
                onClick={(event) => {
                  // The input opens the picker itself; every other part of the row forwards the click so the label
                  // does not read as dead.
                  if (event.target === iconInputRef.current) {
                    return
                  }
                  iconInputRef.current?.click()
                }}
              >
                <InputGroupAddon>
                  <InputGroupText>{messages.iconChoose}</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  ref={iconInputRef}
                  id="titype-icon"
                  type="file"
                  accept=".svg,image/svg+xml"
                  aria-invalid={Boolean(formState.errors.icon)}
                  className="text-transparent file:hidden"
                  onChange={handleIconChange}
                />
                {iconFileName ? (
                  <InputGroupAddon align="inline-end">
                    <InputGroupText className="max-w-40 truncate">{iconFileName}</InputGroupText>
                  </InputGroupAddon>
                ) : null}
              </InputGroup>
              <FieldDescription>{messages.iconHint}</FieldDescription>
              <FieldError errors={[formState.errors.icon]} />
            </Field>
            <Field data-invalid={Boolean(formState.errors.name)}>
              <FieldLabel htmlFor="titype-name" className="gap-1">
                {messages.nameLabel}
                <span aria-hidden="true" className="text-destructive">
                  {text.common.requiredMark}
                </span>
              </FieldLabel>
              {/* maxLength keeps the value at the cap: an extra keystroke is dropped rather than accepted and then
                  flagged, so the counter never has to show a number over the limit. */}
              <InputGroup>
                <InputGroupInput
                  id="titype-name"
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
              <FieldLabel htmlFor="titype-description">{messages.descriptionLabel}</FieldLabel>
              <Input
                id="titype-description"
                aria-invalid={Boolean(formState.errors.description)}
                {...register("description")}
              />
              <FieldError errors={[formState.errors.description]} />
            </Field>
            <Field data-invalid={Boolean(formState.errors.shortcut)}>
              <FieldLabel htmlFor="titype-shortcut">{messages.shortcutLabel}</FieldLabel>
              <Input
                id="titype-shortcut"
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

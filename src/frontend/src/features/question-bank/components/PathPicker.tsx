import { useRef } from 'react'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { useText } from '@/locales'

// PathPicker picks a path the way the question type dialog picks an icon: the native control prints its own wording
// and the browser never exposes the real path, so its text is hidden and the row shows the chosen name instead. A
// directory picker is a file input with the directory attribute, which browsers honour for this one case.
export function PathPicker({
  id,
  directory,
  value,
  onChange,
  ariaInvalid,
}: {
  id?: string
  directory?: boolean
  value: string
  onChange: (value: string) => void
  ariaInvalid?: boolean
}) {
  const text = useText()
  const messages = text.questionBank
  const inputRef = useRef<HTMLInputElement>(null)

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // The relative path carries the folder chain the picker will not otherwise reveal; the first segment is the
    // directory that was chosen.
    const chosen = file
      ? directory
        ? (file.webkitRelativePath.split('/')[0] ?? file.name)
        : file.name
      : ''
    onChange(chosen)
  }

  return (
    <InputGroup
      className="cursor-pointer"
      onClick={(event) => {
        // The input opens the picker itself; every other part of the row forwards the click so the label does not
        // read as dead.
        if (event.target === inputRef.current) {
          return
        }
        inputRef.current?.click()
      }}
    >
      <InputGroupAddon>
        <InputGroupText>{messages.pathChoose}</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        ref={inputRef}
        id={id}
        type="file"
        aria-invalid={ariaInvalid}
        className="text-transparent file:hidden"
        onChange={handleChange}
        {...(directory ? { webkitdirectory: '', directory: '' } : {})}
      />
      {value ? (
        <InputGroupAddon align="inline-end">
          <InputGroupText className="max-w-40 truncate">{value}</InputGroupText>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  )
}
